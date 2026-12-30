(() => {
  "use strict";

  // 単一シーン・単一スキン・埋め込みバッファの仲間専用。外部リソースは読まない。
  window.readCinemaRig = function readCinemaRig(T, arrayBuffer) {
    function check(ok, label) {
      if (!ok) throw new Error("Cinema GLB: " + label);
    }
    const header = new DataView(arrayBuffer);
    const uint = offset => header.getUint32(offset, true);
    check(header.byteLength >= 28 && uint(0) === 0x46546c67 && uint(4) === 2 &&
      uint(8) === header.byteLength && uint(16) === 0x4e4f534a, "header");
    const base = 28 + uint(12);
    check(base <= header.byteLength && uint(base-4) === 0x004e4942 &&
      uint(base-8) === header.byteLength-base, "BIN");
    const data = JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer, 20, uint(12))));
    check(data.buffers.length === 1 && !data.buffers[0].uri &&
      data.buffers[0].byteLength <= header.byteLength-base && !data.images &&
      data.scenes.length === 1 && data.skins.length === 1 && data.animations.length === 1 &&
      data.meshes.length === 1 && !data.extensionsRequired, "layout");

    const widths = {SCALAR:1, VEC3:3, VEC4:4, MAT4:16};
    const types = {5121:Uint8Array, 5123:Uint16Array, 5126:Float32Array};
    function read(id, type, component) {
      const a = data.accessors[id], v = data.bufferViews[a.bufferView];
      const offset = a.byteOffset ?? 0, start = v.byteOffset ?? 0;
      const size = widths[type] * a.count, Type = types[component];
      check(a.type === type && a.componentType === component && !a.sparse && !v.byteStride &&
        !v.buffer && a.count > 0 && offset >= 0 && start >= 0 &&
        offset + size * Type.BYTES_PER_ELEMENT <= v.byteLength &&
        start + v.byteLength <= data.buffers[0].byteLength, "accessor " + id);
      return new Type(arrayBuffer, base + start + offset, size);
    }

    const skin = data.skins[0], jointIds = new Set(skin.joints);
    const nodes = data.nodes.map((n, i) => {
      const obj = jointIds.has(i) ? new T.Bone() : new T.Group();
      obj.name = n.name;
      check(!n.matrix, "TRS");
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
      return obj;
    });
    const root = new T.Group();
    data.nodes.forEach((n, i) => n.children?.forEach(j => nodes[i].add(nodes[j])));
    for (const id of data.scenes[0].nodes) root.add(nodes[id]);
    const parent = nodes[data.nodes.findIndex(n => n.mesh === 0 && n.skin === 0)];
    const inv = read(skin.inverseBindMatrices, "MAT4", 5126);
    check(parent && inv.length === skin.joints.length * 16, "skin");
    const skeleton = new T.Skeleton(skin.joints.map(i => nodes[i]),
      skin.joints.map((_, i) => new T.Matrix4().fromArray(inv, 16*i)));

    // 色係数・頂点色は線形。正規化された16ビットの頂点色もそのままGPUへ渡す。
    const parts = data.meshes[0].primitives.map(p => {
      const a = p.attributes, geo = new T.BufferGeometry();
      check((p.mode ?? 4) === 4 && !p.targets && a.JOINTS_1 == null, "primitive");
      function attribute(name, id, size, component, normalized = false) {
        const array = read(id, "VEC" + size, component);
        check(!!data.accessors[id].normalized === normalized, "normalized " + name);
        geo.setAttribute(name, new T.BufferAttribute(array, size, normalized));
      }
      attribute("position", a.POSITION, 3, 5126);
      attribute("normal", a.NORMAL, 3, 5126);
      attribute("skinIndex", a.JOINTS_0, 4, 5121);
      attribute("skinWeight", a.WEIGHTS_0, 4, 5126);
      if (a.COLOR_0 != null) attribute("color", a.COLOR_0, 4, 5123, true);
      geo.setIndex(new T.BufferAttribute(read(p.indices, "SCALAR", 5123), 1));
      const m = data.materials[p.material];
      const material = new T.MeshStandardMaterial({
        name:m.name, vertexColors:a.COLOR_0 != null,
        side:m.doubleSided ? T.DoubleSide : T.FrontSide
      });
      const mesh = new T.SkinnedMesh(geo, material);
      // 静止時の境界球で軌道を切らない。逆バインド行列は原版の共通座標系。
      mesh.frustumCulled = false;
      mesh.bind(skeleton, new T.Matrix4());
      parent.add(mesh);
      const pbr = m.pbrMetallicRoughness;
      const color = pbr.baseColorFactor ?? [1,1,1,1];
      const emission = m.emissiveFactor ?? [0,0,0];
      const strength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
      function restore() {
        material.color.fromArray(color);
        material.opacity = color[3];
        material.metalness = pbr.metallicFactor ?? 1;
        material.roughness = pbr.roughnessFactor ?? 1;
        material.emissive.fromArray(emission);
        material.emissiveIntensity = strength;
      }
      return {geo, material, restore};
    });

    const clip = data.animations[0];
    const properties = {translation:"position", rotation:"quaternion", scale:"scale"};
    let first = Infinity, last = -Infinity;
    const tracks = clip.channels.map(({sampler, target}) => {
      const s = clip.samplers[sampler], rotation = target.path === "rotation";
      const times = read(s.input, "SCALAR", 5126);
      const values = read(s.output, rotation ? "VEC4" : "VEC3", 5126);
      const size = rotation ? 4 : 3;
      check(properties[target.path] && times.length * size === values.length &&
        ["LINEAR","STEP"].includes(s.interpolation ?? "LINEAR"), "track");
      first = Math.min(first, times[0]);
      last = Math.max(last, times[times.length-1]);
      const Interpolant = s.interpolation === "STEP" ? T.DiscreteInterpolant :
        rotation ? T.QuaternionLinearInterpolant : T.LinearInterpolant;
      return {dest:nodes[target.node][properties[target.path]], curve:new Interpolant(times, values, size)};
    });
    const duration = last-first;
    let disposed = false;
    const rotation=new T.Quaternion(), vector=new T.Vector3();
    function seek(t, next=0, blend=0) {
      check(!disposed && Number.isFinite(t), "seek");
      // 初キーが0秒でない場合も、末尾をループさせず最終キーまで再生する。
      const time = Math.min(last, first + Math.max(0, t));
      for (const {dest, curve} of tracks) {
        dest.fromArray(curve.evaluate(time));
        if (blend>0) {
          const value=curve.evaluate(first+next);
          if (dest.isQuaternion) dest.slerp(rotation.fromArray(value),blend);
          else dest.lerp(vector.fromArray(value),blend);
        }
      }
      for (const part of parts) part.restore();
      root.updateWorldMatrix(true, false);
      root.updateMatrixWorld(true);
      skeleton.update();
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      for (const {geo, material} of parts) {
        geo.dispose();
        material.dispose();
      }
      skeleton.dispose();
      root.clear();
    }
    seek(0);
    return {root, duration, seek, dispose};
  };
})();

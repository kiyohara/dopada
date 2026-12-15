// glass.js と同じ単位、頂点順、材質番号を使う。計算は f64、WebGL へ渡す時だけ f32。
use std::cell::RefCell;
use std::f64::consts::TAU;

const MAX_SIDES: usize = 192;
const RINGS: usize = 268;
const SEGMENTS: usize = 240;
type Point = [f64; 3];
type Ring = [f64; 5]; // 中心 x,y,z と断面の半径 a,b

struct Mesh {
    anchors: [[f64; 2]; 8], // A S D F J K L ;
    circle: [(f64, f64); MAX_SIDES],
    points: [[f32; 7]; RINGS * MAX_SIDES],
    faces: [u16; SEGMENTS * 6 * MAX_SIDES],
    // RGBA32F の2画素に1断面。中心と半径、材質番号、前後の断面番号。
    rings: [[f32; 8]; RINGS],
    sides: usize,
    gpu: bool,
    last_finger: usize,
    rebuild_faces: bool,
    vertex: usize,
    index: usize,
}

// WebAssembly の線形メモリに固定長で確保。ポインタは JS から TypedArray として参照する。
thread_local! {
    static MESH: RefCell<Mesh> = const { RefCell::new(Mesh {
        anchors: [[0.0; 2]; 8],
        circle: [(0.0, 0.0); MAX_SIDES],
        points: [[0.0; 7]; RINGS * MAX_SIDES],
        faces: [0; SEGMENTS * 6 * MAX_SIDES],
        rings: [[0.0; 8]; RINGS],
        sides: 0, gpu: false, last_finger: 0, rebuild_faces: false,
        vertex: 0, index: 0,
    }) };
}

#[no_mangle]
pub extern "C" fn anchors(sides: usize, gpu: bool) -> *mut [f64; 2] {
    MESH.with_borrow_mut(|m| {
        assert!(matches!(sides, 12 | 24 | 48 | 96 | 192));
        m.sides = sides;
        m.last_finger = 8;
        m.gpu = gpu;
        for (i, entry) in m.circle[..sides].iter_mut().enumerate() {
            let a = i as f64 * TAU / sides as f64;
            *entry = (a.cos(), a.sin());
        }
        m.anchors.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn rings() -> *const [f32; 8] {
    MESH.with_borrow(|m| m.rings.as_ptr())
}
#[no_mangle]
pub extern "C" fn points() -> *const [f32; 7] {
    MESH.with_borrow(|m| m.points.as_ptr())
}
#[no_mangle]
pub extern "C" fn faces() -> *const u16 {
    MESH.with_borrow(|m| m.faces.as_ptr())
}
#[no_mangle]
pub extern "C" fn build(finger: usize, dx: f64, dy: f64, reach: f64, lift: f64, press: f64) {
    MESH.with_borrow_mut(|m| {
        m.vertex = 0;
        m.index = 0;
        m.rebuild_faces = m.last_finger != finger;
        let movement = Movement { finger, dx, dy, reach, lift, press };
        m.hand(false, &movement);
        m.hand(true, &movement);
        assert!(m.vertex == RINGS * m.sides);
        // 金色の輪を付ける指が変わったときだけ三角形の接続を作り直す。
        if m.rebuild_faces {
            assert!(m.index == SEGMENTS * 6 * m.sides);
            m.last_finger = finger;
        }
    });
}

struct Movement {
    finger: usize,
    dx: f64,
    dy: f64,
    reach: f64,
    lift: f64,
    press: f64,
}

impl Mesh {
    fn tube(&mut self, rings: &[Ring], material: f32) {
        let start = self.vertex;
        let sides = self.sides;
        for (i, &[x,y,z,a,b]) in rings.iter().enumerate() {
            if self.gpu {
                let n = start / sides + i;
                self.rings[n] = [
                    x as f32, y as f32, z as f32, a as f32, b as f32, material,
                    (n - usize::from(i > 0)) as f32,
                    (n + usize::from(i+1 < rings.len())) as f32,
                ];
                self.vertex += sides;
                continue;
            }
            let prev = rings[i.saturating_sub(1)];
            let next = rings[(i+1).min(rings.len()-1)];
            let (dx,dy,dz) = (next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]);
            let h = (dx*dx+dy*dy).sqrt();
            let d = (dx*dx+dy*dy+dz*dz).sqrt();
            let (ux,uy) = (dy/h,-dx/h);
            let (vx,vy,vz) = (uy*dz/d,-ux*dz/d,h/d);
            let slope = (prev[3]-next[3])/d;
            for &(c,s) in &self.circle[..sides] {
                self.points[self.vertex] = [
                    (x+a*c*ux+b*s*vx) as f32, (y+a*c*uy+b*s*vy) as f32, (z+b*s*vz) as f32,
                    (c*ux*b/a+s*vx+slope*dx/d) as f32, (c*uy*b/a+s*vy+slope*dy/d) as f32,
                    (s*vz+slope*dz/d) as f32, material
                ];
                self.vertex += 1;
            }
        }
        if !self.rebuild_faces { return; }
        for i in start..self.vertex-sides {
            let j = if (i-start+1)%sides == 0 { i+1-sides } else { i+1 };
            self.faces[self.index..self.index+6].copy_from_slice(
                &[i,j,i+sides,j,j+sides,i+sides].map(|v| v as u16)
            );
            self.index += 6;
        }
    }

    // 指の長さを保ちつつ、指先と付け根の距離に合う曲げ角を二分探索する。
    fn digit(&mut self, tip: Point, root: Point, r: f64, length: f64, active: bool) {
        let [dx,dy,dz] = std::array::from_fn(|i| root[i]-tip[i]);
        let h = dx.hypot(dy);
        let d = h.hypot(dz);
        let span = length.max(d);
        let (distal,middle,base) = (0.24*span,0.31*span,0.45*span);
        let projected = |bend:f64| {
            let (s,c) = (0.66*bend).sin_cos();
            let (s2,c2) = bend.sin_cos();
            (distal*c+middle+base*c2,distal*s-base*s2)
        };
        let (mut lo,mut hi) = (0.0,1.65);
        for _ in 0..10 {
            let bend = (lo+hi)*0.5;
            let (u,v) = projected(bend);
            if u.hypot(v)>d { lo=bend; } else { hi=bend; }
        }
        let (u,v) = projected(lo);
        let pitch = dz.atan2(h)-v.atan2(u);
        let advance = |p:Point, angle:f64, dist:f64| {
            let (s,c) = angle.min(1.45).sin_cos();
            [p[0]+dx/h*(c*dist),p[1]+dy/h*(c*dist),p[2]+s*dist]
        };
        let joint1 = advance(tip,pitch+0.66*lo,distal);
        let joint2 = advance(root,pitch-lo,-base);
        let ring = |p:Point,q:Point,t:f64,w:f64,b:f64| [
            p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t, p[2]+(q[2]-p[2])*t, r*w, r*b
        ];
        let end = |t,w| ring(tip,joint1,t,w,0.92*w);
        let mid = |t,w| ring(joint1,joint2,t,w,w);
        let knuckle = |t,w| ring(joint2,root,t,w,w);
        self.tube(&[
            end(0.0,0.04),end(0.032,0.35),end(0.09,0.59),end(0.18,0.76),end(0.31,0.85),end(0.52,0.88),
            end(0.78,0.84),end(0.91,0.9),mid(0.03,0.935),mid(0.15,0.92),mid(0.45,0.916),mid(0.79,0.95),
            mid(0.91,1.02),knuckle(0.015,1.065),knuckle(0.095,1.04),knuckle(0.24,1.0),
            knuckle(0.55,1.04),knuckle(0.76,1.105),knuckle(0.93,1.22),knuckle(1.06,1.16),
            knuckle(1.16,0.84),knuckle(1.24,0.2)
        ], if active { 1.0 } else { 0.0 });
        if active {
            self.tube(&[mid(0.14,0.95),mid(0.2,0.95)],4.0);
            self.tube(&[knuckle(0.13,1.05),knuckle(0.17,1.05)],4.0);
        }
    }

    fn hand(&mut self, mirror: bool, m: &Movement) {
        let sign = if mirror { -1.0 } else { 1.0 };
        let key = |i:usize| if mirror { 7-i } else { i };
        let active = (m.finger >= 4) == mirror;
        let [mut x0,mut y0] = self.anchors[key(0)];
        if active {
            x0 += m.dx*m.reach*0.32;
            y0 += m.dy*m.reach*if m.finger == key(0) { 0.48 } else { 0.29 };
        }
        let section = |x,y,z,w,h| [x0+sign*x,y0+y,z,w,h];
        self.tube(&[
            section(1.68,1.39,1.02,0.09,0.12),section(1.66,1.59,1.03,1.18,0.33),
            section(1.59,1.9,1.04,1.49,0.46),section(1.58,2.24,1.01,1.61,0.54),
            section(1.57,2.66,0.94,1.54,0.58),section(1.53,3.02,0.88,1.46,0.63),
            section(1.45,3.47,0.78,1.26,0.61),section(1.32,3.85,0.76,1.06,0.54),
            section(1.2,4.19,0.74,0.99,0.55),section(0.99,4.84,0.7,1.02,0.61),
            section(0.74,5.6,0.68,1.12,0.68),section(0.25,7.1,0.65,1.34,0.78)
        ],0.0);
        self.tube(&[
            section(3.99,1.84,0.28,0.025,0.03),section(3.94,1.88,0.32,0.2,0.18),
            section(3.82,2.01,0.35,0.3,0.265),section(3.58,2.18,0.44,0.31,0.29),
            section(3.36,2.39,0.48,0.34,0.32),section(3.1,2.55,0.57,0.43,0.4),
            section(2.72,2.84,0.63,0.57,0.5),section(2.21,3.09,0.73,0.59,0.49),section(1.7,3.33,0.76,0.28,0.25)
        ],0.0);
        for i in 0..4 {
            let [x,y] = self.anchors[key(i)];
            let lit = m.finger == key(i);
            let tip = [
                x+if lit { m.dx*m.reach } else { 0.0 },
                y+[0.48,0.44,0.405,0.44][i]+if lit { 1.16*m.dy*m.reach } else { 0.0 },
                if lit { 0.39+0.42*m.lift-0.26*m.press } else { 0.32 }
            ];
            let root = [x0+sign*[0.315,1.1,1.89,2.72][i],y0+[2.02,1.84,1.73,1.88][i],[1.01,1.08,1.13,1.09][i]];
            self.digit(tip,root,[0.271,0.313,0.336,0.327][i],[2.20,2.38,2.42,2.39][i],lit);
        }
        for side in [-1.0,1.0] {
            self.tube(&[section(1.39,3.88,1.32,0.016,0.018),section(1.47+side*0.48,3.39,1.39,0.026,0.02),
                section(1.52+side*0.65,2.94,1.47,0.02,0.026),section(1.57+side*0.86,2.36,1.45,0.004,0.004)],3.0);
        }
        let band = |t,w| section(1.26-0.32*t,4.0+t,0.77,w,w*0.61);
        self.tube(&[band(0.0,1.05),band(0.08,1.14),band(0.21,1.17),band(0.55,1.15),band(0.66,1.07)],2.0);
        let accent = if active { 4.0 } else { 3.0 };
        for t in [0.11,0.48] {
            self.tube(&[band(t,1.18),band(t+0.066,1.18)],accent);
        }
        for (radius,z,material) in [(0.46,1.5,2.0),(0.32,1.69,accent)] {
            self.tube(&[section(1.16,4.31-radius,z,0.004,0.02),section(1.16,4.31,z,radius*0.89,radius*0.6),
                section(1.16,4.31+radius,z,0.004,0.02)],material);
        }
    }
}

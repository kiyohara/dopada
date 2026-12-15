// Generate PNGs locally and verify the decoded URLs before returning them.
import AppKit
import CoreImage

let context = CIContext()
guard let reader = CIDetector(ofType: CIDetectorTypeQRCode, context: context,
                              options: [CIDetectorAccuracy: CIDetectorAccuracyHigh]) else { exit(1) }

for url in CommandLine.arguments.dropFirst() {
    let params: [String: Any] = ["inputMessage": Data(url.utf8), "inputCorrectionLevel": "M"]
    guard let code = CIFilter(name: "CIQRCodeGenerator", parameters: params)?.outputImage else { exit(1) }
    let scaled = code.transformed(by: CGAffineTransform(scaleX: 10, y: 10))
    let white = CIImage(color: .white).cropped(to: scaled.extent.insetBy(dx: -40, dy: -40))
    let image = scaled.composited(over: white)
    guard let cg = context.createCGImage(image, from: image.extent),
          let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:]),
          let rendered = CIImage(data: png),
          let decoded = reader.features(in: rendered).first as? CIQRCodeFeature,
          decoded.messageString == url else { exit(1) }
    print(png.base64EncodedString())
}

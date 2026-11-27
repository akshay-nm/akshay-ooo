// Runs Apple Vision locally on each photo: face landmarks + head angles, and a person segmentation mask.
// Usage: swift analyze.swift <out_dir> <photo>...   (prints JSON, writes <name>.mask.png)
import Foundation
import Vision
import CoreImage
import ImageIO

let args = CommandLine.arguments
let outDir = URL(fileURLWithPath: args[1])
var results: [[String: Any]] = []

for path in args.dropFirst(2) {
  let url = URL(fileURLWithPath: path)
  guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
        let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { continue }
  let W = img.width, H = img.height
  let handler = VNImageRequestHandler(cgImage: img, options: [:])

  let faceReq = VNDetectFaceLandmarksRequest()
  let segReq = VNGeneratePersonSegmentationRequest()
  segReq.qualityLevel = .accurate
  segReq.outputPixelFormat = kCVPixelFormatType_OneComponent8
  try? handler.perform([faceReq, segReq])

  var entry: [String: Any] = ["file": url.lastPathComponent, "width": W, "height": H]
  if let face = faceReq.results?.first {
    let b = face.boundingBox
    entry["bbox"] = [b.minX * Double(W), (1 - b.maxY) * Double(H), b.width * Double(W), b.height * Double(H)]
    entry["yaw"] = face.yaw?.doubleValue ?? 0
    entry["roll"] = face.roll?.doubleValue ?? 0
    entry["pitch"] = face.pitch?.doubleValue ?? 0
    var lm: [String: [[Double]]] = [:]
    let size = CGSize(width: W, height: H)
    let regions: [(String, VNFaceLandmarkRegion2D?)] = [
      ("leftEye", face.landmarks?.leftEye), ("rightEye", face.landmarks?.rightEye),
      ("leftPupil", face.landmarks?.leftPupil), ("rightPupil", face.landmarks?.rightPupil),
      ("leftEyebrow", face.landmarks?.leftEyebrow), ("rightEyebrow", face.landmarks?.rightEyebrow),
      ("nose", face.landmarks?.nose), ("noseCrest", face.landmarks?.noseCrest), ("medianLine", face.landmarks?.medianLine),
      ("outerLips", face.landmarks?.outerLips), ("faceContour", face.landmarks?.faceContour),
    ]
    for (name, region) in regions {
      guard let r = region else { continue }
      lm[name] = r.pointsInImage(imageSize: size).map { [Double($0.x), Double(H) - Double($0.y)] } // y down
    }
    entry["landmarks"] = lm
  }
  if let mask = segReq.results?.first?.pixelBuffer {
    let ci = CIImage(cvPixelBuffer: mask)
    let sx = CGFloat(W) / ci.extent.width, sy = CGFloat(H) / ci.extent.height
    let scaled = ci.transformed(by: CGAffineTransform(scaleX: sx, y: sy))
    let out = outDir.appendingPathComponent(url.deletingPathExtension().lastPathComponent + ".mask.png")
    let ctx = CIContext()
    try? ctx.writePNGRepresentation(of: scaled, to: out, format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!)
    entry["mask"] = out.lastPathComponent
  }
  results.append(entry)
}
let json = try JSONSerialization.data(withJSONObject: results, options: [.prettyPrinted, .sortedKeys])
FileHandle.standardOutput.write(json)

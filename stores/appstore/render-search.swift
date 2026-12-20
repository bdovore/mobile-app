import AppKit
import ImageIO
import UniformTypeIdentifiers

// Rebuild the approved composition with original assets and a flat brand red.
// Run from the mobile-app directory:
// swift stores/appstore/render-search.swift
let width = 3840
let height = 2560
let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let safeArea = CommandLine.arguments.contains("--safe-area")
let filename = safeArea ? "bdovore-search-safe-3840x2560.png" : "bdovore-search-3840x2560.png"
let destination = root.appendingPathComponent("stores/appstore/\(filename)")
let source = root.appendingPathComponent("stores/appstore/sources/collection-grid.png")
let logoURL = root.appendingPathComponent("assets/logo_v2.png")

func color(_ hex: UInt32) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255,
            green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}
let red = color(0xA80000)
let ink = color(0x22211F)
let context = CGContext(data: nil, width: width, height: height,
                        bitsPerComponent: 8, bytesPerRow: width * 4,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
context.translateBy(x: 0, y: CGFloat(height))
context.scaleBy(x: 1, y: -1)
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
context.setAllowsAntialiasing(true)
context.setShouldAntialias(true)

let canvas = NSRect(x: 0, y: 0, width: width, height: height)
NSGradient(starting: color(0xFAF5ED), ending: color(0xF5EEE4))!.draw(in: canvas, angle: 90)

if safeArea {
    // At 3840 × 2560, Apple's search art-safe rectangle is
    // x: 836, y: 765, width: 2168, height: 1030. Preserve the approved
    // composition within it, keeping the outer canvas as background only.
    let scale: CGFloat = 0.39
    context.translateBy(x: (CGFloat(width) - CGFloat(width) * scale) / 2,
                        y: (CGFloat(height) - CGFloat(height) * scale) / 2)
    context.scaleBy(x: scale, y: scale)
}

func rounded(_ rect: NSRect, _ radius: CGFloat, _ fill: NSColor) {
    fill.setFill()
    NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius).fill()
}

// Original logo: no generative reinterpretation.
let logo = NSImage(contentsOf: logoURL)!
logo.draw(in: NSRect(x: 150, y: 180, width: 1260, height: 1260 * logo.size.height / logo.size.width),
          from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)

func text(_ value: String, x: CGFloat, y: CGFloat, size: CGFloat,
          weight: NSFont.Weight = .black, fill: NSColor = ink, maximumWidth: CGFloat? = nil) {
    var font = NSFont.systemFont(ofSize: size, weight: weight)
    if let maximumWidth = maximumWidth {
        let measured = (value as NSString).size(withAttributes: [.font: font]).width
        if measured > maximumWidth {
            font = NSFont.systemFont(ofSize: size * maximumWidth / measured, weight: weight)
        }
    }
    let style = NSMutableParagraphStyle()
    style.lineBreakMode = .byClipping
    (value as NSString).draw(at: NSPoint(x: x, y: y), withAttributes: [
        .font: font, .foregroundColor: fill, .paragraphStyle: style,
        .kern: -size * 0.035
    ])
}
text("Votre collection", x: 200, y: 850, size: 312, maximumWidth: 2010)
text("dans la", x: 200, y: 1155, size: 350)
text("poche.", x: 200, y: 1445, size: 395, fill: red)
text("BD · Mangas · Comics", x: 215, y: 1990, size: 116, weight: .regular, fill: color(0x393632))

// Vector device frame; the screen is the original screenshot, scaled uniformly.
let frame = NSRect(x: 2290, y: 42, width: 1190, height: 2476)
context.saveGState()
context.setShadow(offset: CGSize(width: 20, height: 35), blur: 80,
                  color: NSColor.black.withAlphaComponent(0.24).cgColor)
rounded(frame, 220, color(0x565654))
context.restoreGState()
rounded(frame.insetBy(dx: 5, dy: 5), 216, color(0xBBBBB7))
rounded(frame.insetBy(dx: 12, dy: 12), 210, color(0x282827))
rounded(frame.insetBy(dx: 24, dy: 24), 199, color(0x111111))
let screenshot = NSImage(contentsOf: source)!
let screenWidth: CGFloat = 1102
let screenHeight = screenWidth * screenshot.size.height / screenshot.size.width
let screen = NSRect(x: frame.midX - screenWidth / 2,
                    y: frame.midY - screenHeight / 2,
                    width: screenWidth, height: screenHeight)
context.saveGState()
NSBezierPath(roundedRect: screen, xRadius: 157, yRadius: 157).addClip()
screenshot.draw(in: screen, from: .zero, operation: .sourceOver, fraction: 1,
                respectFlipped: true, hints: [.interpolation: NSImageInterpolation.high])
context.restoreGState()
rounded(NSRect(x: frame.minX - 6, y: 475, width: 9, height: 160), 4, color(0x555553))
rounded(NSRect(x: frame.minX - 6, y: 680, width: 9, height: 160), 4, color(0x555553))
rounded(NSRect(x: frame.maxX - 3, y: 615, width: 9, height: 245), 4, color(0x555553))

NSGraphicsContext.restoreGraphicsState()
let output = CGImageDestinationCreateWithURL(destination as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(output, context.makeImage()!, nil)
guard CGImageDestinationFinalize(output) else { fatalError("PNG export failed") }
print(destination.path)

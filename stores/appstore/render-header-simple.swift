import AppKit
import ImageIO
import UniformTypeIdentifiers

// Original logo and native text, without generated illustration.
// Run from the mobile-app directory:
// swift stores/appstore/render-header-simple.swift
let width = 3840
let height = 1646
let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let largeLogo = CommandLine.arguments.contains("--large")
let filename = largeLogo ? "bdovore-header-simple-v2-3840x1646.png" : "bdovore-header-simple-3840x1646.png"
let destination = root.appendingPathComponent("stores/appstore/\(filename)")
let logoURL = root.appendingPathComponent("assets/logo_v2.png")

func color(_ hex: UInt32) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255,
            green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}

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

color(0xFAF7F1).setFill()
NSRect(x: 0, y: 0, width: width, height: height).fill()

// Center the original full logo, including the character, books and table.
// The original small version fits the central header art-safe area:
// x: 1097, y: 493, width: 1646, height: 661.
// The larger variant intentionally uses more of the canvas; check the
// placement's device crops in App Store Connect.
let logo = NSImage(contentsOf: logoURL)!
let logoWidth: CGFloat = largeLogo ? 2600 : 1320
let logoHeight = logoWidth * logo.size.height / logo.size.width
logo.draw(in: NSRect(x: (CGFloat(width) - logoWidth) / 2,
                     y: largeLogo ? 90 : 487, width: logoWidth, height: logoHeight),
          from: .zero, operation: .sourceOver, fraction: 1,
          respectFlipped: true, hints: [.interpolation: NSImageInterpolation.high])

let signature = "L'app des dévoreurs de BD" as NSString
let attributes: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: largeLogo ? 112 : 84, weight: .medium),
    .foregroundColor: color(largeLogo ? 0xA80000 : 0x2B2523)
]
let size = signature.size(withAttributes: attributes)
signature.draw(at: NSPoint(x: (CGFloat(width) - size.width) / 2, y: largeLogo ? 1260 : 1040),
               withAttributes: attributes)

NSGraphicsContext.restoreGraphicsState()
let output = CGImageDestinationCreateWithURL(destination as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(output, context.makeImage()!, nil)
guard CGImageDestinationFinalize(output) else { fatalError("PNG export failed") }
print(destination.path)

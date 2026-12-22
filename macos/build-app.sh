#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_BUNDLE="$ROOT_DIR/Figregator.app"
CONTENTS_DIR="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

rm -rf "$APP_BUNDLE"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"

# Generate custom AppIcon.icns
ICONSET_DIR="$SCRIPT_DIR/Figregator.iconset"
BASE_PNG="$SCRIPT_DIR/icon-1024.png"
rm -rf "$ICONSET_DIR" "$BASE_PNG"
mkdir -p "$ICONSET_DIR"
swift "$SCRIPT_DIR/make-icon.swift" "$SCRIPT_DIR/icon-source.jpg" "$BASE_PNG"

for sz in 16 32 128 256 512; do
  sips -z $sz $sz "$BASE_PNG" --out "$ICONSET_DIR/icon_${sz}x${sz}.png" >/dev/null
  sz2=$((sz * 2))
  sips -z $sz2 $sz2 "$BASE_PNG" --out "$ICONSET_DIR/icon_${sz}x${sz}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET_DIR" -o "$RESOURCES_DIR/AppIcon.icns"
rm -rf "$ICONSET_DIR" "$BASE_PNG"

# Compile native Swift macOS app & Apple Intelligence helper
swiftc \
  -O \
  -framework Cocoa \
  -framework WebKit \
  "$SCRIPT_DIR/FigregatorApp.swift" \
  -o "$MACOS_DIR/Figregator"

swiftc \
  -O \
  -parse-as-library \
  -framework FoundationModels \
  "$SCRIPT_DIR/apple-ai.swift" \
  -o "$MACOS_DIR/apple-ai" 2>/dev/null || true

# Create Info.plist
cat > "$CONTENTS_DIR/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>Figregator</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.figregator.app</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Figregator</string>
  <key>CFBundleDisplayName</key>
  <string>Figregator</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
EOF

/usr/libexec/PlistBuddy -c "Add :FigregatorProjectDir string $ROOT_DIR" "$CONTENTS_DIR/Info.plist"

# Install into /Applications/Figregator.app
rm -rf "/Applications/Figregator.app"
cp -R "$APP_BUNDLE" "/Applications/Figregator.app"

echo "Built $APP_BUNDLE and installed to /Applications/Figregator.app"

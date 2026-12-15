Pod::Spec.new do |s|
  s.name           = 'KopiaNearby'
  s.version        = '1.0.0'
  s.summary        = 'Phone-to-phone Bluetooth LE exchange for KOPIA Local'
  s.description    = 'Advertises, scans and exchanges small messages with nearby KOPIA Local phones.'
  s.license        = 'AGPL-3.0-only'
  s.author         = 'KOPIA Local'
  s.homepage       = 'https://github.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CoreBluetooth'
  s.source_files   = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end

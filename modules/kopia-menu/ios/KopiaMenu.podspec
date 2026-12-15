Pod::Spec.new do |s|
  s.name           = 'KopiaMenu'
  s.version        = '1.0.0'
  s.summary        = 'On-device PDF table reader'
  s.description    = 'Extracts positioned text from Scolarest PDF sheets.'
  s.license        = 'AGPL-3.0-only'
  s.author         = 'KOPIA Local'
  s.homepage       = 'https://github.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'PDFKit', 'Vision'
  s.source_files   = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end

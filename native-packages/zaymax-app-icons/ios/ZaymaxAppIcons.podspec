Pod::Spec.new do |s|
  s.name           = 'ZaymaxAppIcons'
  s.version        = '1.0.0'
  s.summary        = 'User-selected alternate iOS app icons for Zaymax.'
  s.description    = 'A local Expo module using public UIKit APIs to read and change the app icon.'
  s.license        = { :type => 'MIT' }
  s.author         = 'Zaymax'
  s.homepage       = 'https://zaymax.net'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'UIKit'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end

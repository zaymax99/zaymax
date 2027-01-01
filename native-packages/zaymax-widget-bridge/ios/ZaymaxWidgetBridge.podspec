Pod::Spec.new do |s|
  s.name           = 'ZaymaxWidgetBridge'
  s.version        = '1.0.0'
  s.summary        = 'Shares Zaymax widget data and drives the workout Live Activity.'
  s.description    = 'A local Expo module that writes widget data to the Zaymax App Group and reloads WidgetKit timelines.'
  s.license        = { :type => 'MIT' }
  s.author         = 'Zaymax'
  s.homepage       = 'https://zaymax.app'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # ActivityKit exists on iOS 16.1+ only; the app still deploys to iOS 15.1.
  s.weak_frameworks = 'ActivityKit', 'WatchConnectivity'

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
  s.resource_bundles = {
    'ZaymaxWidgetBridgePrivacy' => ['PrivacyInfo.xcprivacy']
  }
end

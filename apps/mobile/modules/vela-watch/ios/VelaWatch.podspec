Pod::Spec.new do |s|
  s.name           = 'VelaWatch'
  s.version        = '1.0.0'
  s.summary        = "Puts the athlete's Vela sessions on her Apple Watch with WorkoutKit."
  s.description    = "Schedules the coming week's sessions as custom workouts through WorkoutKit's WorkoutScheduler."
  s.author         = 'Vela'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.license        = { :type => 'Proprietary' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # WorkoutKit is iOS 17+ and the app runs from 16.4: weak-linked, and every call behind #available.
  s.frameworks      = 'HealthKit'
  s.weak_frameworks = 'WorkoutKit'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }
end

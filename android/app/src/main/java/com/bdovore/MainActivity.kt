package com.mobileapp.bdovore

import android.content.res.Configuration
import android.os.Bundle
import androidx.core.view.WindowCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory;

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "bdovore"

  /**
   * Returns the instance of the [ReactActivityDelegate].
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName)

  // react-native-screens override - important to avoid crash during app restoration
  override fun onCreate(savedInstanceState: Bundle?) {
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    super.onCreate(savedInstanceState);
  }

  // The activity is not re-created when the system theme changes: Android would keep
  // the navigation buttons (and the veil behind them) of the previous theme
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    val night = newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK
    WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars =
        night != Configuration.UI_MODE_NIGHT_YES
  }

  // Called when the JS side has nothing left to go back to (root of the first tab).
  // React Native (0.81, targetSdk 36) disables its back callback there and never
  // enables it again: once the app is resumed, the back button would always send
  // it to the background instead of popping screens. Send the task to the
  // background ourselves, as Android does by default, keeping the callback enabled.
  override fun invokeDefaultOnBackPressed() {
    if (!moveTaskToBack(false)) {
      super.invokeDefaultOnBackPressed()
    }
  }
}

# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# op-sqlite : classes appelées depuis le code natif (JNI)
-keep class com.op.sqlite.** { *; }

# VisionCamera : classes hybrides fbjni appelées depuis le code natif
-keep class com.mrousavy.camera.** { *; }

# React Native : libreact_devsupportjni enregistre ces classes par JNI au démarrage,
# même en release (InspectorFlags) ; les règles fournies par RN ne les couvrent pas
-keep class com.facebook.react.devsupport.** { *; }

# react-native-screens : RNScreensFragmentFactory reconnaît ses fragments au nom de leur package
# lors de la recréation de l'activité (pliage, redimensionnement, retour après arrêt du processus).
# Sans ces noms, l'app plante au lieu de restaurer l'écran.
-keep class com.swmansion.rnscreens.** { *; }

# Fresco : ImageMetaData stocke un android.graphics.ColorSpace (API 26+). Si R8 la fusionne avec
# d'autres classes, son champ devient un Object relu avec un check-cast vers ColorSpace, qui plante
# sous Android 7 (NoClassDefFoundError). Empêche la fusion de ces classes utilitaires.
-keep class com.facebook.imageutils.** { *; }

# ML Kit (scanner de codes-barres) : ces classes sont créées par leur nom au démarrage. La règle
# fournie par la bibliothèque ne garde plus leur constructeur depuis AGP 9 : la caméra restait
# bloquée sur « Initialisation de la caméra… », en release seulement.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }

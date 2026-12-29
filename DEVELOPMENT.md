# Running the tests

With Node.js 20 or later, run this from the project folder.

    node --test app.test.js

# Building the Android app

Open the [android](./android) folder in Android Studio and install Android SDK 36.

If you prefer the command line, you'll need Python 3, JDK 21 and Android Build Tools 36.0.0.

    python android/build_local.py <android-sdk-path> <jdk-path>

The script creates a debug signing key the first time you run it. Keep it private.

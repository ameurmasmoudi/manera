// onnxruntime-react-native ships a legacy unimodule.json, so Expo's autolinking takes it for an
// Expo module and skips it as a React Native package; it's then linked by neither and its native
// module is null at runtime ("Cannot read property 'install' of null"). Declaring it here links it.
module.exports = {
  dependencies: {
    "onnxruntime-react-native": {
      platforms: {
        android: {
          packageImportPath: "import ai.onnxruntime.reactnative.OnnxruntimePackage;",
          packageInstance: "new OnnxruntimePackage()",
        },
      },
    },
  },
};

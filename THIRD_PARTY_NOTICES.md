# Third-party software, models and assets

SNAPMON's own code: see the repository. Everything below is served from the deployed site itself (vendored, pinned
versions) and is bundled inside the Android app (APK), which also shows this list in Settings → Open-source licences.
The Android app does not include the developer-only WebGPU build of ONNX Runtime Web.

| Component | Use | Licence | Source |
|---|---|---|---|
| TensorFlow.js 4.22.0 | runtime for the detector + classifier part of the recognition engine | Apache-2.0 | https://github.com/tensorflow/tfjs |
| @tensorflow-models/mobilenet 2.1.1 | MobileNet wrapper | Apache-2.0 | https://github.com/tensorflow/tfjs-models |
| @tensorflow-models/coco-ssd 2.2.3 | COCO-SSD wrapper | Apache-2.0 | https://github.com/tensorflow/tfjs-models |
| MobileNet v2 weights (ImageNet) | production classifier | Apache-2.0 (TF Hub / Kaggle Models) | tfhub.dev/google/imagenet/mobilenet_v2_100_224 |
| SSDLite MobileNet v2 weights (COCO) | production detector | Apache-2.0 | storage.googleapis.com/tfjs-models |
| ONNX Runtime Web 1.20.1 | runtime for the TinyCLIP part of the recognition engine | MIT | https://github.com/microsoft/onnxruntime |
| TinyCLIP ViT-39M/16 (Microsoft) weights | vocabulary model of the standard recognition engine | MIT | https://github.com/microsoft/Cream/tree/main/TinyCLIP, https://huggingface.co/wkcn |
| Fonts: Pixelify Sans, Chakra Petch | UI fonts (website: Google Fonts; Android app: bundled woff2 files from fontsource 5.3.0, licence files included) | SIL Open Font License 1.1 | fonts.google.com, https://fontsource.org |
| Capacitor 8.6.2 (@capacitor/core, /android, /app 8.1.2) | Android app shell: Android System WebView host, local file server, hardware Back / app lifecycle | MIT | https://github.com/ionic-team/capacitor |
| AndroidX (AppCompat, Core, CoordinatorLayout, SplashScreen, WebKit, Activity, Fragment) | Android app shell libraries pulled in by Capacitor | Apache-2.0 | https://developer.android.com/jetpack/androidx |
| three.js 0.170.0 (`build/three.module.min.js`, vendored in `src/village-lab/vendor/` with its licence file) | **developer-only** Village Laboratory experiment (renderer C, 3D); only in development APKs built with `--dev-tools`, never in a release package | MIT | https://github.com/mrdoob/three.js |

Evaluated but **not shipped**: Apple MobileCLIP / MobileCLIP2 (Apple ML research licence, non-commercial),
MetaCLIP (CC-BY-NC), OpenAI CLIP ViT-B/32 (used only as an accuracy reference in the lab; its model card discourages
deployment), SigLIP (Apache-2.0 but ≥ 90 MB vision tower). Transformers.js is not used.

The lab's evaluation photos come from Wikimedia Commons, are downloaded only inside CI for measurement, and are never
committed or deployed.

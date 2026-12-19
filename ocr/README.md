# 本地文字识别

此目录的公开资源只在需要浏览器本机识别时加载，不包含个人截图或账单。第一次使用需要联网下载约 27 MB，之后浏览器会尝试缓存。

- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) 的中文 PP-OCRv4 检测、识别模型和字表来自 [@gutenye/ocr-models 1.4.2](https://www.npmjs.com/package/@gutenye/ocr-models/v/1.4.2) 的 assets 目录。参见 [Apache 2.0](LICENSE-PaddleOCR.txt) 和 [模型分发包许可](LICENSE-ocr-models.txt)。
- [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) 的 WebAssembly 运行库来自 dist 目录。参见 [MIT 许可](LICENSE-onnxruntime.txt) 和 [第三方声明](ThirdPartyNotices-onnxruntime.txt)。

以上模型、运行库和字表均以原文件分发。图像预处理、文字区域合并、逐行解码和账单解析代码位于上级目录。

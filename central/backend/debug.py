import cv2
import numpy as np
import onnxruntime as ort

session = ort.InferenceSession("models/yolov26n/best.onnx")
input_name = session.get_inputs()[0].name

img = np.zeros((1, 3, 640, 640), dtype=np.float32)

outputs = session.run(None, {input_name: img})

for output in outputs:
    print(output.shape)
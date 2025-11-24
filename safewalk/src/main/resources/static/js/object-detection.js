const objectDetectionApp = {
    session: null,
    video: null,
    canvas: null,
    ctx: null,
    lastCarVibrationTime: 0,
    lastPersonVibrationTime: 0,
    audioContext: null,
    animationFrameId: null,
    personSound11: null, // 11시 방향 사람 음성
    personSound12: null, // 12시 방향 사람 음성
    personSound1: null,  // 1시 방향 사람 음성
    carSound11: null,    // 11시 방향 차량 음성
    carSound12: null,    // 12시 방향 차량 음성
    carSound1: null,     // 1시 방향 차량 음성
    CUSTOM_CLASSES: [
        'air cleaner', 'animal', 'bed', 'bench', 'bicycle', 'blank', 'blinder dot', 'bollard', 'box', 'bump', 'car', 'cart', 'chair', 'desk', 'dryingrack', 'fan', 'fire hydrant', 'flower garden', 'mat', 'motorcycle', 'no parking sign', 'paper', 'person', 'pet', 'playground equipment', 'pot', 'refridgerator', 'sign', 'sofa', 'staircase handle', 'streetlight', 'table', 'trash can', 'tree', 'water purifier'
    ],

    async init() {
        console.log("Initializing Object Detection App");
        this.video = document.getElementById('video-feed');
        this.overlayContainer = document.getElementById('detection-overlay');
        const loadingIndicator = document.getElementById('loading-indicator');

        if (!this.video || !this.overlayContainer || !loadingIndicator) {
            console.error("Required elements not found in the DOM.");
            return;
        }

        try {
            loadingIndicator.textContent = '카메라를 불러오는 중...';
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' },
                audio: false
            });

            this.video.srcObject = stream;
            this.video.onloadedmetadata = () => {
                loadingIndicator.textContent = '모델을 불러오는 중...';
                this.loadModel();
            };

            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            document.body.addEventListener('click', () => {
                if (this.audioContext.state === 'suspended') {
                    this.audioContext.resume();
                }
            }, { once: true });

            // 사람 방향별 음성 파일 로드
            this.loadAudio('/audio/11person.mp3').then(buffer => this.personSound11 = buffer);
            this.loadAudio('/audio/12person.mp3').then(buffer => this.personSound12 = buffer);
            this.loadAudio('/audio/1person.mp3').then(buffer => this.personSound1 = buffer);

            // 차량 방향별 음성 파일 로드
            this.loadAudio('/audio/11car.mp3').then(buffer => this.carSound11 = buffer);
            this.loadAudio('/audio/12car.mp3').then(buffer => this.carSound12 = buffer);
            this.loadAudio('/audio/1car.mp3').then(buffer => this.carSound1 = buffer);

        } catch (error) {
            console.error("Initialization failed:", error);
            loadingIndicator.textContent = '오류: 초기화에 실패했습니다. 콘솔을 확인하세요.';
        }
    },

    async loadAudio(url) {
        if (!this.audioContext) return null;
        try {
            const response = await fetch(url);
            const arrayBuffer = await response.arrayBuffer();
            return await this.audioContext.decodeAudioData(arrayBuffer);
        } catch (error) {
            console.error(`Failed to load audio file: ${url}`, error);
            return null;
        }
    },

    playBuffer(buffer) {
        if (!buffer || !this.audioContext || this.audioContext.state !== 'running') return;
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioContext.destination);
        source.start(0);
    },

    async loadModel() {
        const loadingIndicator = document.getElementById('loading-indicator');
        try {
            this.session = await ort.InferenceSession.create('/best.quant.onnx', {
                executionProviders: ['webgl', 'wasm'],
            });
            loadingIndicator.style.display = 'none';
            this.detectLoop();
        } catch (error) {
            console.error("Failed to load the ONNX model:", error);
            loadingIndicator.textContent = '오류: 모델 로딩 실패. ' + error.message;
        }
    },

    async detectLoop() {
        if (!this.session || !this.video || this.video.readyState < 2) {
            this.animationFrameId = requestAnimationFrame(() => this.detectLoop());
            return;
        }
        if (this.video.videoWidth === 0) {
            this.animationFrameId = requestAnimationFrame(() => this.detectLoop());
            return;
        }

        const modelInputSize = 640;
        const inputTensor = await this.preprocess(this.video, modelInputSize);
        const feeds = { 'images': inputTensor };
        const results = await this.session.run(feeds);
        this.drawDetections(results.output0, modelInputSize);
        this.animationFrameId = requestAnimationFrame(() => this.detectLoop());
    },

    async preprocess(video, modelInputSize) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = modelInputSize;
        tempCanvas.height = modelInputSize;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(video, 0, 0, modelInputSize, modelInputSize);
        const imageData = tempCtx.getImageData(0, 0, modelInputSize, modelInputSize);
        const { data } = imageData;
        const red = [], green = [], blue = [];
        for (let i = 0; i < data.length; i += 4) {
            red.push(data[i] / 255.0);
            green.push(data[i + 1] / 255.0);
            blue.push(data[i + 2] / 255.0);
        }
        const input = [...red, ...green, ...blue];
        return new ort.Tensor('float32', input, [1, 3, modelInputSize, modelInputSize]);
    },

    drawDetections(outputTensor, modelInputSize) {
        if (!this.overlayContainer) return;
        this.overlayContainer.innerHTML = '';
        const videoRect = this.video.getBoundingClientRect();
        let videoDisplayWidth = videoRect.width;
        let videoDisplayHeight = videoRect.height;
        let videoOffsetX = 0;
        let videoOffsetY = 0;
        const videoAspectRatio = this.video.videoWidth / this.video.videoHeight;
        const containerAspectRatio = videoRect.width / videoRect.height;

        if (videoAspectRatio > containerAspectRatio) {
            videoDisplayHeight = videoRect.width / videoAspectRatio;
            videoOffsetY = (videoRect.height - videoDisplayHeight) / 2;
        } else {
            videoDisplayWidth = videoRect.height * videoAspectRatio;
            videoOffsetX = (videoRect.width - videoDisplayWidth) / 2;
        }

        const scaleX = videoDisplayWidth / modelInputSize;
        const scaleY = videoDisplayHeight / modelInputSize;

        const [batchSize, numChannels, numProposals] = outputTensor.dims;
        const transposedData = [];
        for (let i = 0; i < numProposals; i++) {
            transposedData[i] = [];
            for (let j = 0; j < numChannels; j++) {
                transposedData[i][j] = outputTensor.data[j * numProposals + i];
            }
        }

        const confidenceThreshold = 0.5;
        const iouThreshold = 0.7;
        let boxes = [];
        for (let i = 0; i < numProposals; i++) {
            const data = transposedData[i];
            const scores = data.slice(4);
            const [classId, probability] = scores.reduce((result, score, index) => {
                if (score > result[1]) return [index, score];
                return result;
            }, [-1, 0]);

            if (probability > confidenceThreshold) {
                const [x, y, w, h] = data.slice(0, 4);
                boxes.push({
                    classId: classId,
                    probability: probability,
                    bounding: [(x - 0.5 * w), (y - 0.5 * h), w, h],
                });
            }
        }

        const iou = (box1, box2) => {
            const x1 = Math.max(box1.bounding[0], box2.bounding[0]);
            const y1 = Math.max(box1.bounding[1], box2.bounding[1]);
            const x2 = Math.min(box1.bounding[0] + box1.bounding[2], box2.bounding[0] + box2.bounding[2]);
            const y2 = Math.min(box1.bounding[1] + box1.bounding[3], box2.bounding[1] + box2.bounding[3]);
            const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
            const area1 = box1.bounding[2] * box1.bounding[3];
            const area2 = box2.bounding[2] * box2.bounding[3];
            return intersection / (area1 + area2 - intersection);
        };

        boxes.sort((a, b) => b.probability - a.probability);
        const finalBoxes = [];
        while (boxes.length > 0) {
            finalBoxes.push(boxes[0]);
            boxes = boxes.filter(box => iou(boxes[0], box) < iouThreshold);
        }

        let hasPersonVibratedThisFrame = false;
        let hasCarVibratedThisFrame = false;

        finalBoxes.forEach(box => {
            const className = this.CUSTOM_CLASSES[box.classId];

            if (className === 'person') {
                if (!hasPersonVibratedThisFrame) {
                    const now = performance.now();
                    const soundInterval = 4000; 

                    if (now - this.lastPersonVibrationTime > soundInterval) {
                        const [x, y, w, h] = box.bounding;
                        const boxCenterX = x + w / 2;
                        const oneThirdWidth = modelInputSize / 3;
                        
                        let soundToPlay = null;
                        if (boxCenterX < oneThirdWidth) {
                            soundToPlay = this.personSound11;
                        } else if (boxCenterX <= 2 * oneThirdWidth) {
                            soundToPlay = this.personSound12;
                        } else {
                            soundToPlay = this.personSound1;
                        }
                        
                        this.playBuffer(soundToPlay);
                        navigator.vibrate([100]);
                        this.lastPersonVibrationTime = now;
                        hasPersonVibratedThisFrame = true;
                    }
                }
            } else if (className === 'car') {
                if (!hasCarVibratedThisFrame) {
                    const now = performance.now();
                    const carSoundInterval = 4000; // 차량 음성 재생 간격

                    if (now - this.lastCarVibrationTime > carSoundInterval) {
                        const [x, y, w, h] = box.bounding;
                        const boxCenterX = x + w / 2;
                        const oneThirdWidth = modelInputSize / 3;

                        let soundToPlay = null;
                        if (boxCenterX < oneThirdWidth) {
                            soundToPlay = this.carSound11;
                        } else if (boxCenterX <= 2 * oneThirdWidth) {
                            soundToPlay = this.carSound12;
                        } else {
                            soundToPlay = this.carSound1;
                        }

                        this.playBuffer(soundToPlay);
                        navigator.vibrate([100]);
                        this.lastCarVibrationTime = now;
                        hasCarVibratedThisFrame = true;
                    }
                }
            }

            const [x, y, w, h] = box.bounding;
            const boxElement = document.createElement('div');
            boxElement.style.position = 'absolute';
            boxElement.style.left = `${videoOffsetX + x * scaleX}px`;
            boxElement.style.top = `${videoOffsetY + y * scaleY}px`;
            boxElement.style.width = `${w * scaleX}px`;
            boxElement.style.height = `${h * scaleY}px`;
            boxElement.style.border = '2px solid #00FF00';
            boxElement.style.pointerEvents = 'none';

            const textElement = document.createElement('div');
            textElement.textContent = `${className}: ${Math.round(box.probability * 100)}%`;
            textElement.style.backgroundColor = '#00FF00';
            textElement.style.color = '#000000';
            textElement.style.padding = '2px 5px';
            textElement.style.position = 'absolute';
            textElement.style.top = '-20px';
            textElement.style.left = '0';
            textElement.style.whiteSpace = 'nowrap';
            boxElement.appendChild(textElement);

            this.overlayContainer.appendChild(boxElement);
        });
    },

    playSound(frequency, duration) {
        if (!this.audioContext) return;
        const oscillator = this.audioContext.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
        oscillator.connect(this.audioContext.destination);
        oscillator.start();
        oscillator.stop(this.audioContext.currentTime + duration / 1000);
    }
};

function onLoaded() {
    console.log("Morpheus is loaded, initializing app.");
    objectDetectionApp.init();
}

function onResume() {
    console.log("App resumed.");
    if (objectDetectionApp.session) {
        objectDetectionApp.detectLoop();
    }
}

function onPause() {
    console.log("App paused.");
    if (objectDetectionApp.animationFrameId) {
        cancelAnimationFrame(objectDetectionApp.animationFrameId);
    }
}
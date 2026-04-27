let world;

function setup() {
  createCanvas(960, 640);
  noSmooth();
  rectMode(CORNER);
  world = new PixelWorld();
}

function draw() {
  world.update();
  world.draw();
}

function mousePressed() {
  world.mousePressed();
}

function keyPressed() {
  world.keyPressed(key);
}

class PixelWorld {
  constructor() {
    this.p = 10;
    this.cols = floor(width / this.p);
    this.rows = floor(height / this.p);
    this.t = 0;

    // 0 robot, 1 transform, 2 claw
    this.state = 0;

    this.message = "Move in front of camera to color robot.";
    this.coinCount = 0;

    this.background = new PixelBackground(this.cols, this.rows, this.p);
    this.camera = new CameraTracker();

    this.robot = new PixelRobot(floor(this.cols / 2), this.rows - 7, this.p);
    this.transform = new TransformSystem(this.p);
    this.claw = new PixelClawMachine(this.p);

    this.coins = [];
    this.sparkles = [];

    this.sound = new SoundFX();
  }

  update() {
    let i;
    this.t++;

    this.background.update();
    this.camera.update();
    this.sound.update();

    if (this.state === 0) {
      this.robot.update(this.camera, this.t);
      this.robot.applyGestureColor(this.camera);

      for (i = 0; i < this.coins.length; i++) {
        this.coins[i].update(this.robot.slotX, this.robot.slotY);

        if (this.coins[i].inserted && !this.coins[i].counted) {
          this.coins[i].counted = true;
          this.coinCount += 1;
          this.robot.feedCoin();
          this.spawnSpark(this.robot.slotX, this.robot.slotY, "#ffe27a", 14);
          this.sound.playCoin();

          this.state = 1;
          this.transform.start(this.robot.x * this.p, this.robot.y * this.p);
          this.message = "Mechanical transform...";
        }
      }

      for (i = this.coins.length - 1; i >= 0; i--) {
        if (this.coins[i].life <= 0) this.coins.splice(i, 1);
      }
    } else if (this.state === 1) {
      this.robot.update(this.camera, this.t);
      this.robot.applyGestureColor(this.camera);

      this.transform.update();

      if (this.transform.tickSpark) {
        this.transform.tickSpark = false;
        this.spawnSpark(
          this.transform.cx + random(-140, 140),
          this.transform.cy - random(40, 220),
          "#7be8ff",
          8
        );
        this.sound.playTransformStep();
      }

      if (this.transform.done) {
        this.state = 2;
        this.claw.reset();
        this.message = "A/D move, S drop.";
      }
    } else if (this.state === 2) {
      this.claw.update(this.camera, this.t);

      if (this.claw.justGrab) {
        this.claw.justGrab = false;
        this.sound.playGrab();
      }

      if (this.claw.justWin) {
        this.claw.justWin = false;
        this.spawnSpark(
          this.claw.chuteCenterX,
          this.claw.chuteCenterY,
          "#7be8ff",
          22
        );
        this.sound.playWin();
      }

      if (this.claw.justFail) {
        this.claw.justFail = false;
        this.sound.playFail();
      }

      this.message = "A/D move, S drop | Wins: " + this.claw.winCount;
    }

    for (i = 0; i < this.sparkles.length; i++) this.sparkles[i].update();
    for (i = this.sparkles.length - 1; i >= 0; i--) {
      if (this.sparkles[i].life <= 0) this.sparkles.splice(i, 1);
    }
  }

  draw() {
    this.background.draw();

    if (this.state === 0) {
      this.robot.draw(this.coinCount);
      this.drawCoins();
      this.drawSparkles();
      this.drawHudRobot();
      this.camera.drawPreview(98, 86);
    } else if (this.state === 1) {
      this.robot.draw(this.coinCount);
      this.transform.draw();
      this.drawSparkles();
      this.drawHudTransform();
      this.camera.drawPreview(98, 86);
    } else {
      this.claw.draw();
      this.drawSparkles();
      this.drawHudClaw();
      this.camera.drawPreview(98, 86);
    }
  }

  drawCoins() {
    let i;
    for (i = 0; i < this.coins.length; i++) this.coins[i].draw(this.p);
  }

  drawSparkles() {
    let i;
    for (i = 0; i < this.sparkles.length; i++) this.sparkles[i].draw(this.p);
  }

  drawHudRobot() {
    this.box(3, 3, 61, 8, "#101628");
    this.box(4, 4, 59, 6, "#1b2540");
    this.label("ROBOT MODE", 6, 5, "#f7f1dc");
    this.label("Gesture changes color / Mouse click coin", 6, 8, "#7fe6ff");

    this.box(85, 3, 29, 8, "#101628");
    this.box(86, 4, 27, 6, "#1b2540");
    this.label("COINS " + this.coinCount, 88, 5, "#ffe27a");
  }

  drawHudTransform() {
    this.box(3, 3, 61, 8, "#101628");
    this.box(4, 4, 59, 6, "#1b2540");
    this.label("TRANSFORM MODE", 6, 5, "#f7f1dc");
    this.label("Head->Rail Arm->Claw Chest->Cabinet", 6, 8, "#7fe6ff");

    this.box(38, 30, 30, 5, "#13244a");
    this.box(39, 31, floor(28 * this.transform.progress()), 3, "#7be8ff");
  }

  drawHudClaw() {
    this.box(3, 3, 61, 8, "#101628");
    this.box(4, 4, 59, 6, "#1b2540");
    this.label("CLAW MODE", 6, 5, "#f7f1dc");
    this.label(this.message, 6, 8, "#7fe6ff");

    this.box(82, 3, 32, 8, "#101628");
    this.box(83, 4, 30, 6, "#1b2540");
    this.label("WINS " + this.claw.winCount, 85, 5, "#ffe27a");
  }

  mousePressed() {
    userStartAudio();

    // coin only by mouse
    if (this.state === 0) this.throwCoin();
  }

  keyPressed(k) {
    if (k === "r" || k === "R") {
      this.resetAll();
      return;
    }

    if (this.state === 2) {
      this.claw.keyPressed(k);
      if (k === "s" || k === "S") this.sound.playDrop();
    }
  }

  throwCoin() {
    if (this.coins.length < 6) {
      this.coins.push(
        new PixelCoin(this.robot.x - 18, this.robot.y - 34, this.p)
      );
      this.sound.playToss();
    }
  }

  spawnSpark(x, y, color, count) {
    let i;
    for (i = 0; i < count; i++)
      this.sparkles.push(new PixelSparkle(x, y, this.p, color));
  }

  resetAll() {
    this.state = 0;
    this.message = "Move in front of camera to color robot.";
    this.coinCount = 0;
    this.coins = [];
    this.sparkles = [];
    this.robot.reset();
    this.transform.reset();
    this.claw.reset();
  }

  box(x, y, w, h, color) {
    push();
    fill(color);
    noStroke();
    rect(x * this.p, y * this.p, w * this.p, h * this.p);
    pop();
  }

  label(txt, x, y, color) {
    push();
    fill(color);
    noStroke();
    textSize(12);
    textFont("monospace");
    text(txt, x * this.p, (y + 1) * this.p - 2);
    pop();
  }
}

class PixelBackground {
  constructor(cols, rows, p) {
    this.cols = cols;
    this.rows = rows;
    this.p = p;
    this.stars = [];
    let i;
    for (i = 0; i < 24; i++) {
      this.stars.push({
        x: floor(random(cols)),
        y: floor(random(4, 25)),
        ph: random(TWO_PI),
      });
    }
  }

  update() {}

  draw() {
    this.sky();
    this.ground();
  }

  sky() {
    let y;
    let i;

    for (y = 0; y < this.rows; y++) {
      if (y < 25) this.band(0, y, this.cols, 1, "#1a1435");
      else if (y < 47) this.band(0, y, this.cols, 1, "#3b2c59");
      else this.band(0, y, this.cols, 1, "#5a3f67");
    }

    for (i = 0; i < this.stars.length; i++) {
      if (sin(frameCount * 0.05 + this.stars[i].ph) > -0.25) {
        this.band(this.stars[i].x, this.stars[i].y, 1, 1, "#fff5d9");
      }
    }

    this.band(14, 14, 8, 8, "#ffd56a");
    this.band(15, 15, 6, 6, "#ffb760");
  }

  ground() {
    let x;
    this.band(0, 66, this.cols, 14, "#181d31");
    this.band(0, 65, this.cols, 1, "#2d3654");
    for (x = 0; x < this.cols; x += 2) {
      this.band(x, 66, 1, 14, x % 4 === 0 ? "#202845" : "#141928");
    }
  }

  band(x, y, w, h, color) {
    push();
    noStroke();
    fill(color);
    rect(x * this.p, y * this.p, w * this.p, h * this.p);
    pop();
  }
}

class CameraTracker {
  constructor() {
    this.cam = null;
    this.detector = null;
    this.poses = [];

    this.leftMove = 0;
    this.rightMove = 0;
    this.topMove = 0;
    this.centerMove = 0;

    this.cam = createCapture(VIDEO);
    this.cam.size(320, 240);
    this.cam.hide();

    this.detector = ml5.bodyPose("MoveNet", this.modelReady.bind(this));
  }

  modelReady() {
    this.detectNext();
  }

  detectNext() {
    if (!this.detector) return;
    this.detector.detect(this.cam, this.gotPoses.bind(this));
  }

  gotPoses(results) {
    if (results && results.length > 0) this.poses = results;
    else this.poses = [];
    this.detectNext();
  }

  getPoint(keypoints, name) {
    let i;
    for (i = 0; i < keypoints.length; i++) {
      if (keypoints[i].name === name) return keypoints[i];
    }
    return null;
  }

  update() {
    let l = 0;
    let r = 0;
    let t = 0;
    let c = 0;

    if (this.poses.length > 0) {
      let kp = this.poses[0].keypoints;
      let nose = this.getPoint(kp, "nose");
      let lw = this.getPoint(kp, "left_wrist");
      let rw = this.getPoint(kp, "right_wrist");

      let hasNose = nose && nose.confidence > 0.15;
      let hasL = lw && lw.confidence > 0.15;
      let hasR = rw && rw.confidence > 0.15;

      if (hasNose && hasL && lw.y < nose.y - 15) l = 1;
      if (hasNose && hasR && rw.y < nose.y - 15) r = 1;

      if (l > 0 && r > 0) {
        t = 1;
        c = 1;
      } else if (l > 0 || r > 0) {
        c = 0.45;
      }
    }

    this.leftMove = lerp(this.leftMove, l, 0.2);
    this.rightMove = lerp(this.rightMove, r, 0.2);
    this.topMove = lerp(this.topMove, t, 0.2);
    this.centerMove = lerp(this.centerMove, c, 0.2);
  }

  drawPreview(x, y) {
    push();
    fill("#101628");
    noStroke();
    rect(x - 64, y - 46, 128, 92);

    if (this.cam) {
      push();
      translate(x + 52, y - 34);
      scale(-1, 1);
      image(this.cam, 0, 0, 104, 68);
      pop();
    } else {
      fill("#1a2440");
      rect(x - 52, y - 34, 104, 68);
    }

    noFill();
    stroke("#7be8ff");
    strokeWeight(2);
    rect(x - 58, y - 40, 116, 80);
    pop();
  }
}

class PixelRobot {
  constructor(x, y, p) {
    this.x = x;
    this.y = y;
    this.p = p;

    this.eyeShift = 0;
    this.headShift = 0;
    this.armSwing = 0;
    this.armRaise = 0;
    this.coreGlow = 0;
    this.slotGlow = 0;
    this.bob = 0;
    this.antenna = 0;
    this.slotX = 0;
    this.slotY = 0;

    this.targetTint = color("#7f79e6");
    this.tintMix = 0;
  }

  update(camera, t) {
    this.eyeShift = lerp(
      this.eyeShift,
      (camera.rightMove - camera.leftMove) * 2.5,
      0.08
    );
    this.headShift = lerp(
      this.headShift,
      (camera.rightMove - camera.leftMove) * 2,
      0.06
    );
    this.armRaise = lerp(
      this.armRaise,
      (camera.leftMove + camera.rightMove + camera.topMove) * 3.4,
      0.08
    );
    this.armSwing = lerp(
      this.armSwing,
      sin(t * 0.08) * 1.6 + (camera.rightMove - camera.leftMove) * 2.2,
      0.08
    );
    this.coreGlow = lerp(this.coreGlow, 0.3 + camera.centerMove * 0.8, 0.08);
    this.slotGlow = lerp(this.slotGlow, 0.18 + camera.centerMove * 0.72, 0.08);
    this.bob = sin(t * 0.05) * 1.1;
    this.antenna = sin(t * 0.08) * 1.5;
    this.slotX = this.x * this.p;
    this.slotY = this.y * this.p - 125 + floor(this.bob) * this.p;
  }

  applyGestureColor(camera) {
    if (camera.topMove > 0.28) {
      this.targetTint = color("#ffe27a");
      this.tintMix = lerp(this.tintMix, 1, 0.12);
    } else if (camera.leftMove > 0.25 && camera.leftMove > camera.rightMove) {
      this.targetTint = color("#7be8ff");
      this.tintMix = lerp(this.tintMix, 1, 0.12);
    } else if (camera.rightMove > 0.25 && camera.rightMove > camera.leftMove) {
      this.targetTint = color("#ff8ed8");
      this.tintMix = lerp(this.tintMix, 1, 0.12);
    } else if (camera.centerMove > 0.22) {
      this.targetTint = color("#b8ffb1");
      this.tintMix = lerp(this.tintMix, 0.9, 0.12);
    } else {
      this.tintMix = lerp(this.tintMix, 0, 0.08);
    }
  }
  mix(baseHex) {
    let a = color(baseHex);
    let b = this.targetTint;
    return color(
      lerp(red(a), red(b), this.tintMix * 0.42),
      lerp(green(a), green(b), this.tintMix * 0.42),
      lerp(blue(a), blue(b), this.tintMix * 0.42)
    );
  }

  feedCoin() {
    this.coreGlow = 1.15;
  }

  reset() {
    this.coreGlow = 0;
    this.slotGlow = 0;
    this.tintMix = 0;
    this.targetTint = color("#7f79e6");
  }

  draw(coinCount) {
    push();
    translate(this.x * this.p, this.y * this.p + floor(this.bob) * this.p);
    this.shadow();
    this.arm(-1, true);
    this.arm(1, true);
    this.legs();
    this.body(coinCount);
    this.head();
    this.arm(-1, false);
    this.arm(1, false);
    pop();
  }

  px(x, y, w, h, col) {
    push();
    noStroke();
    fill(col);
    rect(x * this.p, y * this.p, w * this.p, h * this.p);
    pop();
  }

  shadow() {
    this.px(-18, -1, 36, 2, "#0c1120");
    this.px(-14, 1, 28, 1, "#080d18");
  }

  legs() {
    this.px(-9, -3, 5, 4, this.mix("#3b4e74"));
    this.px(4, -3, 5, 4, this.mix("#3b4e74"));
    this.px(-11, 1, 9, 2, "#24314e");
    this.px(2, 1, 9, 2, "#24314e");
  }

  body(coinCount) {
    let glow =
      this.coreGlow > 0.75
        ? "#8af6ff"
        : this.coreGlow > 0.45
        ? "#58ddff"
        : "#28b7d6";
    let trim = coinCount >= 1 ? "#ffe27a" : "#ff8ed8";

    this.px(-15, -28, 30, 30, this.mix("#6a5fd2"));
    this.px(-13, -26, 26, 26, this.mix("#7f79e6"));
    this.px(-11, -24, 22, 22, this.mix("#334d82"));
    this.px(-14, -27, 1, 28, "#b5b0ff");
    this.px(13, -27, 1, 28, "#24345b");
    this.px(-15, -28, 30, 1, "#ddd8ff");
    this.px(-10, -19, 20, 10, "#28416a");
    this.px(-8, -17, 16, 6, "#3f5c94");
    this.px(-5, -14, 10, 3, "#11192b");
    this.px(-4, -13, 8, 1, this.slotGlow > 0.55 ? "#fff0a8" : "#3d4b6a");
    this.px(-5, -15, 10, 1, "#ffd56e");
    this.px(-3, -8, 6, 5, glow);
    this.px(-2, -7, 4, 3, "#e7ffff");
    this.px(-12, -5, 24, 1, trim);
    this.px(-10, -2, 20, 1, "#91aef1");
  }

  head() {
    let hx = floor(this.headShift);
    this.px(-10 + hx, -43, 20, 13, this.mix("#ff8ed8"));
    this.px(-8 + hx, -41, 16, 11, this.mix("#ffb3e7"));
    this.px(-7 + hx, -40, 14, 9, this.mix("#5f6ddd"));
    this.px(-9 + hx, -44, 18, 1, "#ffe8ff");
    this.px(-9 + hx, -31, 18, 2, "#2a3760");
    this.px(-1 + hx, -48, 2, 5, "#93a8cf");
    this.px(
      -2 + hx,
      -49 + floor(this.antenna),
      4,
      1,
      sin(frameCount * 0.08) > 0 ? "#ffe27a" : "#7be8ff"
    );
    this.px(-6 + hx, -38, 4, 4, "#10253f");
    this.px(2 + hx, -38, 4, 4, "#10253f");
    this.px(-5 + hx + floor(this.eyeShift), -37, 2, 2, "#7be8ff");
    this.px(3 + hx + floor(this.eyeShift), -37, 2, 2, "#7be8ff");
    this.px(-5 + hx, -32, 10, 2, "#273456");
    this.px(-3 + hx, -32, 1, 2, "#ffd56e");
    this.px(0 + hx, -32, 1, 2, "#ffd56e");
    this.px(3 + hx, -32, 1, 2, "#ffd56e");
  }

  arm(side, back) {
    let colors;
    let sx = side < 0 ? -18 : 14;
    let upperY = -24 - floor(this.armRaise);
    let elbowY = -14 - floor(this.armRaise * 0.5);
    let lowerY = -12 - floor(this.armRaise * 0.5);
    let swing = floor(this.armSwing * side);
    let foreX;
    let handX;

    if (back) colors = [this.mix("#304061"), this.mix("#465c86"), "#202b42"];
    else if (side < 0)
      colors = [this.mix("#ff8d6d"), this.mix("#ffc06d"), "#823f4e"];
    else colors = [this.mix("#4fd2ff"), this.mix("#9cecff"), "#2f4f8a"];

    this.px(sx + swing, upperY, 4, 11, colors[0]);
    this.px(sx + 1 + swing, upperY + 1, 2, 9, colors[1]);
    this.px(sx + swing, upperY + 4, 4, 1, colors[2]);
    this.px(
      side < 0 ? sx - 1 + swing : sx + 1 + swing,
      elbowY,
      6,
      3,
      colors[2]
    );
    foreX = side < 0 ? sx - 4 + swing * 2 : sx + 2 + swing * 2;
    this.px(foreX, lowerY, 6, 10, colors[0]);
    this.px(foreX + 1, lowerY + 1, 4, 8, colors[1]);
    this.px(foreX, lowerY + 4, 6, 1, colors[2]);
    handX = side < 0 ? foreX - 2 : foreX + 3;
    this.px(handX, lowerY + 8, 4, 4, colors[0]);
    this.px(handX + 1, lowerY + 9, 2, 2, "#ecf8ff");
  }
}

class TransformSystem {
  constructor(p) {
    this.p = p;
    this.active = false;
    this.timer = 0;
    this.maxTimer = 150;
    this.cx = 0;
    this.cy = 0;
    this.done = false;
    this.tickSpark = false;
  }

  start(cx, cy) {
    this.active = true;
    this.timer = this.maxTimer;
    this.cx = cx;
    this.cy = cy;
    this.done = false;
    this.tickSpark = false;
  }

  reset() {
    this.active = false;
    this.timer = 0;
    this.done = false;
    this.tickSpark = false;
  }

  progress() {
    if (!this.active) return 0;
    return constrain((this.maxTimer - this.timer) / this.maxTimer, 0, 1);
  }

  seg(a, b) {
    let k = this.progress();
    if (k <= a) return 0;
    if (k >= b) return 1;
    return (k - a) / (b - a);
  }

  update() {
    if (!this.active) return;

    this.timer--;
    this.tickSpark = false;

    if (this.timer % 7 === 0) this.tickSpark = true;

    if (this.timer <= 0) {
      this.active = false;
      this.done = true;
    }
  }

  draw() {
    if (!this.active) return;

    let k = this.progress();
    let headLift = this.seg(0.0, 0.2);
    let shoulderExpand = this.seg(0.12, 0.36);
    let armRail = this.seg(0.25, 0.54);
    let chestOpen = this.seg(0.34, 0.74);
    let legFold = this.seg(0.58, 0.92);
    let lockIn = this.seg(0.8, 1.0);

    push();
    noStroke();

    fill(120, 230, 255, 25 + 90 * (1 - abs(0.5 - k) * 2));
    rect(0, 0, width, height);

    fill("#ff8ed8");
    rect(this.cx - 78, this.cy - 430 - 95 * headLift, 156, 34);
    fill("#ffe8ff");
    rect(this.cx - 70, this.cy - 422 - 95 * headLift, 140, 8);

    fill("#4fd2ff");
    rect(
      this.cx - 180 - 70 * shoulderExpand,
      this.cy - 255,
      65 + 90 * shoulderExpand,
      18
    );
    rect(
      this.cx + 115 - 20 * shoulderExpand,
      this.cy - 255,
      65 + 90 * shoulderExpand,
      18
    );

    let armSpan = 70 + 175 * armRail;
    fill("#7ba5e6");
    rect(this.cx - armSpan, this.cy - 230, armSpan * 2, 10);
    fill("#2f4f8a");
    rect(this.cx - armSpan + 10, this.cy - 225, armSpan * 2 - 20, 4);

    let chamberH = 30 + 175 * chestOpen;
    fill("#1a2f55");
    rect(this.cx - 132, this.cy - 255, 264, chamberH);
    fill("#7be8ff");
    rect(this.cx - 132, this.cy - 255, 264, 3);
    fill("#ff8ed8");
    rect(this.cx - 132, this.cy - 255 + chamberH - 3, 264, 3);

    let i;
    for (i = 0; i < 9; i++) {
      let yy = this.cy - 245 + i * 18;
      fill(123, 232, 255, 26);
      rect(this.cx - 128, yy, 256, 1);
    }

    fill("#24314e");
    rect(this.cx - 168, this.cy - 20, 336, 35 + 84 * legFold);
    fill("#3b4e74");
    rect(this.cx - 150, this.cy + 8, 300, 16 + 36 * legFold);

    let lockW = 8 + 16 * lockIn;
    fill("#ffe27a");
    rect(this.cx - 160, this.cy - 120, lockW, 48);
    rect(this.cx + 160 - lockW, this.cy - 120, lockW, 48);

    push();
    noFill();
    stroke(123, 232, 255, 120);
    strokeWeight(2);
    ellipse(
      this.cx,
      this.cy - 180,
      280 + 130 * k,
      80 + 20 * sin(frameCount * 0.2)
    );
    pop();

    fill("#13244a");
    rect(320, 180, 320, 16);
    fill("#7be8ff");
    rect(324, 184, floor(312 * k), 8);

    pop();
  }
}

class PixelCoin {
  constructor(x, y, p) {
    this.x = x * p;
    this.y = y * p;
    this.p = p;
    this.vx = 4.8;
    this.vy = -2.2;
    this.inserted = false;
    this.counted = false;
    this.life = 260;
  }

  update(slotX, slotY) {
    let dx, dy, d;
    this.life--;

    if (!this.inserted) {
      this.x += this.vx;
      this.y += this.vy;
      this.vy += 0.18;

      dx = slotX - this.x;
      dy = slotY - this.y;
      d = dist(this.x, this.y, slotX, slotY);

      if (d < 220) {
        this.vx = this.vx * 0.82 + dx * 0.035;
        this.vy = this.vy * 0.82 + dy * 0.035;
      }

      if (d < 24) {
        this.inserted = true;
        this.x = slotX;
        this.y = slotY;
        this.life = 20;
      }
    }
  }

  draw(p) {
    push();
    noStroke();
    fill("#ffe27a");
    rect(this.x - p * 1.5, this.y - p * 1.5, p * 3, p * 3);
    fill("#fff3ba");
    rect(this.x - p, this.y - p, p, p);
    fill("#d4982f");
    rect(this.x + p * 0.5, this.y + p * 0.5, p, p);
    pop();
  }
}

class PixelSparkle {
  constructor(x, y, p, color) {
    this.x = x;
    this.y = y;
    this.p = p;
    this.color = color;
    this.vx = random(-2.5, 2.5);
    this.vy = random(-2.5, 1.2);
    this.life = 24;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.08;
    this.life--;
  }

  draw(p) {
    push();
    noStroke();
    fill(this.color);
    rect(this.x, this.y, p, p);
    pop();
  }
}

class PixelClawMachine {
  constructor(p) {
    this.p = p;
    this.body = { x: 17, y: 7, w: 62, h: 57 };
    this.glass = { x: 22, y: 13, w: 48, h: 38 };
    this.chute = { x: 71, y: 19, w: 6, h: 22 };

    this.chuteCenterX = (this.chute.x + 3) * this.p;
    this.chuteCenterY = (this.chute.y + 4) * this.p;

    this.clawX = 46 * this.p;
    this.clawTopY = 15 * this.p;
    this.cable = 2 * this.p;
    this.mode = 0;
    this.grabIndex = -1;
    this.dropDepth = 49 * this.p;

    this.toys = [];
    this.winCount = 0;

    this.lightPhase = 0;
    this.neonBoost = 0;

    this.justGrab = false;
    this.justWin = false;
    this.justFail = false;

    this.reset();
  }

  reset() {
    this.clawX = 46 * this.p;
    this.cable = 2 * this.p;
    this.mode = 0;
    this.grabIndex = -1;
    this.dropDepth = 49 * this.p;
    this.toys = [];
    this.winCount = 0;
    this.lightPhase = 0;
    this.neonBoost = 0;
    this.justGrab = false;
    this.justWin = false;
    this.justFail = false;
    this.makeToys();
  }

  makeToys() {
    let i, j;
    for (j = 0; j < 2; j++) {
      for (i = 0; i < 8; i++) {
        this.toys.push(
          new ClawToy(
            (24.5 + i * 5.4) * this.p + random(-2, 2),
            (41 + j * 4.4) * this.p + random(-2, 2),
            this.p
          )
        );
      }
    }
  }

  keyPressed(k) {
    if ((k === "s" || k === "S") && this.mode === 0) {
      this.mode = 1;
      this.dropDepth = this.findDropDepth();
    }
  }

  update(camera, t) {
    let i;
    this.justGrab = false;
    this.justWin = false;
    this.justFail = false;

    this.lightPhase += 0.11;
    this.neonBoost = max(0, this.neonBoost - 0.01);

    if (camera.centerMove > 0.45)
      this.neonBoost = min(1, this.neonBoost + 0.02);

    if (this.mode === 0) {
      if (keyIsDown(65)) this.clawX -= 4.8;
      if (keyIsDown(68)) this.clawX += 4.8;

      if (camera.leftMove > 0.55 && camera.rightMove < 0.3) this.clawX -= 2.0;
      if (camera.rightMove > 0.55 && camera.leftMove < 0.3) this.clawX += 2.0;
      if (camera.topMove > 0.58 && camera.centerMove > 0.2) {
        this.mode = 1;
        this.dropDepth = this.findDropDepth();
      }

      this.clawX = constrain(this.clawX, 24.5 * this.p, 68.5 * this.p);
    } else if (this.mode === 1) {
      this.cable += 6.3;
      this.applyMagnetAssist();

      if (this.tipY() >= this.dropDepth) {
        this.tryGrab();
        this.mode = 2;
      }
    } else if (this.mode === 2) {
      this.cable -= 6.2;

      if (this.grabIndex >= 0) {
        this.toys[this.grabIndex].x = this.clawX - this.p;
        this.toys[this.grabIndex].y = this.tipY() + this.p * 0.7;
      }

      if (this.cable <= 2 * this.p) {
        this.cable = 2 * this.p;

        // if grabbed then win directly
        if (this.grabIndex >= 0) {
          this.toys[this.grabIndex].won = true;
          this.winCount += 1;
          this.justWin = true;
          this.grabIndex = -1;
        } else {
          this.justFail = true;
        }

        this.mode = 0;
      }
    }

    for (i = this.toys.length - 1; i >= 0; i--) {
      this.toys[i].update(this.glass, this.p);
      if (this.toys[i].won) this.toys.splice(i, 1);
    }
  }

  findDropDepth() {
    let i;
    let d = 49 * this.p;
    for (i = 0; i < this.toys.length; i++) {
      if (!this.toys[i].grabbed) {
        if (abs(this.toys[i].x + this.p - this.clawX) < 24) {
          d = min(d, this.toys[i].y - this.p * 0.8);
        }
      }
    }
    return constrain(d, 34 * this.p, 49 * this.p);
  }

  applyMagnetAssist() {
    let i;
    let tx = this.clawX;
    let ty = this.tipY() + this.p * 0.2;

    for (i = 0; i < this.toys.length; i++) {
      if (!this.toys[i].grabbed && !this.toys[i].won) {
        let d = dist(tx, ty, this.toys[i].x + this.p, this.toys[i].y + this.p);
        if (d < 95) {
          let pull = map(d, 0, 95, 0.065, 0.01);
          this.toys[i].x = lerp(this.toys[i].x, tx - this.p, pull);
          this.toys[i].y = lerp(this.toys[i].y, ty - this.p, pull);
        }
      }
    }
  }

  tipY() {
    return this.clawTopY + this.cable + this.p * 2;
  }

  tryGrab() {
    let i;
    let best = -1;
    let bestD = 99999;
    let tx = this.clawX;
    let ty = this.tipY();

    for (i = 0; i < this.toys.length; i++) {
      if (!this.toys[i].grabbed) {
        let d = dist(tx, ty, this.toys[i].x + this.p, this.toys[i].y + this.p);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }

    if (best >= 0 && bestD < 46) {
      this.grabIndex = best;
      this.toys[best].grabbed = true;
      this.justGrab = true;
    }
  }

  draw() {
    this.drawShell();
    this.drawInside();
    this.drawDecor();
    this.drawToys();
    this.drawClaw();
  }

  drawShell() {
    this.px(this.body.x, this.body.y, this.body.w, this.body.h, "#0e1731");
    this.px(
      this.body.x + 1,
      this.body.y + 1,
      this.body.w - 2,
      this.body.h - 2,
      "#132449"
    );
    this.px(
      this.body.x + 2,
      this.body.y + 2,
      this.body.w - 4,
      this.body.h - 4,
      "#0b1730"
    );

    this.px(this.body.x, this.body.y, this.body.w, 1, "#7be8ff");
    this.px(
      this.body.x,
      this.body.y + this.body.h - 1,
      this.body.w,
      1,
      "#ff8ed8"
    );
    this.px(this.body.x, this.body.y, 1, this.body.h, "#7be8ff");
    this.px(
      this.body.x + this.body.w - 1,
      this.body.y,
      1,
      this.body.h,
      "#ff8ed8"
    );

    this.px(this.body.x + 19, this.body.y + 1, 24, 3, "#ff8ed8");
    this.px(this.body.x + 20, this.body.y + 2, 22, 1, "#ffe8ff");

    this.px(this.chute.x, this.chute.y, this.chute.w, this.chute.h, "#1a2742");
    this.px(this.chute.x + 1, this.chute.y + 1, this.chute.w - 2, 7, "#2a4f82");
    this.px(this.chute.x + 1, this.chute.y + 9, this.chute.w - 2, 1, "#7be8ff");
  }

  drawInside() {
    this.px(this.glass.x, this.glass.y, this.glass.w, this.glass.h, "#1a2f55");
    this.px(
      this.glass.x + 1,
      this.glass.y + 1,
      this.glass.w - 2,
      this.glass.h - 2,
      "#1f3d70"
    );
    this.px(
      this.glass.x,
      this.glass.y + this.glass.h - 4,
      this.glass.w,
      4,
      "#0f1a30"
    );

    let i;
    for (i = 0; i < 11; i++) {
      this.px(
        this.glass.x,
        this.glass.y + i * 3,
        this.glass.w,
        1,
        "rgba(123,232,255,0.15)"
      );
    }

    let scanX = floor(
      map(
        sin(this.lightPhase),
        -1,
        1,
        this.glass.x + 2,
        this.glass.x + this.glass.w - 8
      )
    );
    this.px(scanX, this.glass.y + 2, 6, 1, "#7be8ff");
  }

  drawDecor() {
    let i;
    for (i = 0; i < 11; i++) {
      let lx = this.body.x + 3 + i * 5;
      let onA = sin(this.lightPhase + i * 0.55) > 0;
      let onB = sin(this.lightPhase + i * 0.55 + 1.6) > 0;
      this.px(lx, this.body.y + 4, 1, 1, onA ? "#7be8ff" : "#2f4c74");
      this.px(
        lx,
        this.body.y + this.body.h - 4,
        1,
        1,
        onB ? "#ff8ed8" : "#3a4f74"
      );
    }

    this.drawGear(this.body.x + 2, this.body.y + 9, 3, this.lightPhase * 0.8);
    this.drawGear(
      this.body.x + this.body.w - 6,
      this.body.y + 11,
      3,
      -this.lightPhase * 0.8
    );

    this.px(this.body.x + 8, this.body.y + 6, 1, 5, "#48658e");
    this.px(this.body.x + this.body.w - 9, this.body.y + 6, 1, 5, "#48658e");

    if (this.neonBoost > 0.01) {
      push();
      noFill();
      stroke(123, 232, 255, 120 * this.neonBoost);
      strokeWeight(2);
      rect(
        this.body.x * this.p - 6,
        this.body.y * this.p - 6,
        this.body.w * this.p + 12,
        this.body.h * this.p + 12
      );
      pop();
    }
  }

  drawGear(gx, gy, s, a) {
    let px = gx * this.p;
    let py = gy * this.p;
    let r = s * this.p * 0.5;

    push();
    translate(px, py);
    rotate(a);

    noStroke();
    fill("#48658e");
    rect(-r, -r, r * 2, r * 2);

    fill("#86a8d6");
    rect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);

    fill("#5f84b7");
    rect(-r * 0.2, -r - 2, r * 0.4, 3);
    rect(-r * 0.2, r - 1, r * 0.4, 3);
    rect(-r - 2, -r * 0.2, 3, r * 0.4);
    rect(r - 1, -r * 0.2, 3, r * 0.4);
    pop();
  }

  drawToys() {
    let i;
    for (i = 0; i < this.toys.length; i++) this.toys[i].draw(this.p);
  }

  drawClaw() {
    this.px(this.glass.x, this.glass.y - 2, this.glass.w, 1, "#7ba5e6");

    push();
    stroke("#d5e7ff");
    strokeWeight(3);
    line(this.clawX, this.clawTopY, this.clawX, this.clawTopY + this.cable);
    pop();

    push();
    noStroke();
    fill("#b9d6ff");
    rect(this.clawX - this.p, this.clawTopY + this.cable, this.p * 2, this.p);
    fill("#5b7eb9");
    rect(
      this.clawX - this.p * 0.7,
      this.clawTopY + this.cable + 2,
      this.p * 1.4,
      this.p * 0.5
    );
    pop();

    push();
    stroke("#d8e8ff");
    strokeWeight(3);
    let open = this.mode === 1 ? this.p * 0.6 : this.p * 1.35;
    let cy = this.clawTopY + this.cable + this.p;
    line(this.clawX - this.p * 0.8, cy, this.clawX - open, cy + this.p * 1.2);
    line(this.clawX + this.p * 0.8, cy, this.clawX + open, cy + this.p * 1.2);
    pop();
  }

  px(x, y, w, h, c) {
    push();
    noStroke();
    fill(c);
    rect(x * this.p, y * this.p, w * this.p, h * this.p);
    pop();
  }
}

class ClawToy {
  constructor(x, y, p) {
    this.x = x;
    this.y = y;
    this.p = p;
    this.vx = random(-0.18, 0.18);
    this.vy = 0;
    this.grabbed = false;
    this.won = false;
    this.kind = floor(random(0, 4));
    this.bob = random(TWO_PI);
  }

  update(glass, p) {
    if (this.grabbed) return;

    this.bob += 0.05;
    this.vy += 0.13;
    this.x += this.vx;
    this.y += this.vy;

    let floorY = (glass.y + glass.h - 3) * p;
    if (this.y > floorY) {
      this.y = floorY;
      this.vy *= -0.22;
      this.vx *= 0.9;
    }

    let leftX = (glass.x + 1) * p;
    let rightX = (glass.x + glass.w - 3) * p;
    if (this.x < leftX) this.x = leftX;
    if (this.x > rightX) this.x = rightX;
  }

  draw(p) {
    let yy = this.y + sin(this.bob) * 0.8;

    push();
    noStroke();

    if (this.kind === 0) {
      fill("#ffb3e7");
      rect(this.x, yy, p * 2, p * 2);
      fill("#ffe1f4");
      rect(this.x + p * 0.4, yy + p * 0.4, p, p * 0.6);
    } else if (this.kind === 1) {
      fill("#7be8ff");
      rect(this.x, yy, p * 2, p * 2);
      fill("#e0f8ff");
      rect(this.x + p * 0.4, yy + p * 0.4, p, p * 0.6);
    } else if (this.kind === 2) {
      fill("#ffe27a");
      rect(this.x, yy, p * 2, p * 2);
      fill("#fff4c8");
      rect(this.x + p * 0.4, yy + p * 0.4, p, p * 0.6);
    } else {
      fill("#b8ffb1");
      rect(this.x, yy, p * 2, p * 2);
      fill("#e7ffd8");
      rect(this.x + p * 0.4, yy + p * 0.4, p, p * 0.6);
    }

    pop();
  }
}

class SoundFX {
  constructor() {
    this.a = new p5.Oscillator("triangle");
    this.b = new p5.Oscillator("square");
    this.c = new p5.Oscillator("sine");
    this.d = new p5.Oscillator("sawtooth");

    this.a.start();
    this.b.start();
    this.c.start();
    this.d.start();

    this.a.amp(0);
    this.b.amp(0);
    this.c.amp(0);
    this.d.amp(0);

    this.ta = 0;
    this.tb = 0;
    this.tc = 0;
    this.td = 0;
    this.mode = 0;
  }

  playToss() {
    this.ta = 8;
    this.a.freq(280);
    this.a.amp(0.05, 0.01);
  }

  playCoin() {
    this.tb = 10;
    this.b.freq(660);
    this.b.amp(0.08, 0.01);
  }

  playDrop() {
    this.mode = 1;
    this.tc = 12;
    this.c.freq(280);
    this.c.amp(0.07, 0.01);
  }

  playGrab() {
    this.mode = 2;
    this.tc = 10;
    this.c.freq(190);
    this.c.amp(0.08, 0.01);
  }

  playFail() {
    this.mode = 3;
    this.tc = 14;
    this.c.freq(140);
    this.c.amp(0.07, 0.01);
  }

  playWin() {
    this.mode = 4;
    this.tc = 20;
    this.c.freq(520);
    this.c.amp(0.1, 0.01);
  }

  playTransformStep() {
    this.td = 5;
    this.d.freq(120 + random(-12, 12));
    this.d.amp(0.03, 0.005);
  }

  update() {
    if (this.ta > 0) {
      this.ta--;
      this.a.freq(280 - (8 - this.ta) * 10);
      if (this.ta === 0) this.a.amp(0, 0.08);
    }

    if (this.tb > 0) {
      this.tb--;
      this.b.freq(660 + this.tb * 24);
      if (this.tb === 0) this.b.amp(0, 0.06);
    }

    if (this.td > 0) {
      this.td--;
      if (this.td === 0) this.d.amp(0, 0.04);
    }

    if (this.tc > 0) {
      this.tc--;

      if (this.mode === 1) this.c.freq(280 - (12 - this.tc) * 8);
      else if (this.mode === 2) this.c.freq(190 + (10 - this.tc) * 5);
      else if (this.mode === 3) this.c.freq(140 - (14 - this.tc) * 3);
      else if (this.mode === 4)
        this.c.freq(520 + sin((20 - this.tc) * 0.8) * 130);

      if (this.tc === 0) this.c.amp(0, 0.08);
    }
  }
}

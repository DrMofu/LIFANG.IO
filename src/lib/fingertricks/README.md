# 指法播放接口

调用方异步取得当前公式的播放对象，之后可以同步读取任意时刻的完整姿态。无需挂载画布，也无需启动播放器。

```ts
import { loadFingertricks } from "@/lib/fingertricks/playback";

const clip = await loadFingertricks({
  method: "pll-h:pll-h-1",
  moves: ["M2", "U", "M2", "U2", "M2", "U", "M2"],
});

const frame = clip.sample(1.23);
const { position, quaternion } = frame.hands.R.wrist;
const joints = frame.hands.L.joints;
const move = clip.steps[frame.stepIndex].turn;
const progress = frame.turnProgress;
```

`method` 取公式变体的 `active.key`，`moves` 取 `parseAlgorithm(active.algo)`。同一公式有多套指法时，可传入从 0 开始的 `take`，省略时使用第一套。默认算法会校验公式与动作包是否一致。

[H Perm 公式二](./classic/left-h.ts)只有一套左手指法。动作包内含左手两种 90° 曲线，`leftOnly` 为真时只使用 `hands.L`。第一步的 `G(L@F)` 就是起始姿态。第 3、9 步各拨一次，其余步骤各拨两次，最后一拨完成时停止。若要重算，在 Lab 运行 `node --import tsx scripts/left-h.mjs`，然后按下文导出。

## 加载和取消

普通练习不请求手套或轨迹包。首次开启指法时，页面并行加载手套、算法和渲染模块。默认算法模块就绪后请求完整轨迹包。所有公式共享该包，首次读取时解压并解析索引，播放时按动作段解码曲线，只缓存最近两个动作段。已完成的加载在同一页面内直接复用。

两个资源默认使用 Brotli。浏览器通过 HTTP 解码，无需 JavaScript 支持 Brotli。Next.js 用 `Accept-Encoding` 选择表示，并返回 `Vary: Accept-Encoding`。不支持 br 时内部改写到同版 gzip 文件。若静态镜像漏发 Brotli 编码头，加载器会改读对应的 gzip 文件。部署时一同发布两种文件，并保留编码头及缓存区分。不要再压缩已编码的文件。

生产构建会在 `next.config.ts` 中分别按两个 Brotli 文件的内容生成版本参数。只有版本匹配的请求才返回一年有效的浏览器缓存策略。用户重新访问时，浏览器可直接从本地缓存读取未改动的文件，仍需解压并初始化场景。无痕浏览、清理数据或浏览器回收缓存后可能需要重新下载。开发环境保留无版本地址，方便调试。

替换数据后重新构建并发布即可，无需手动修改版本号。用户打开新版页面时，变更过的文件会使用新地址。已打开的页面沿用原来的播放对象，刷新后才会切换。部署时请保留 URL 查询参数，不要给无版本地址加长期缓存。

向 `loadFingertricks` 传入可选的 `signal: controller.signal` 可取消等待。退出指法时页面会调用 `controller.abort()`，忽略过期结果并释放场景。最后一个调用方退出后，如果没有新公式接手请求，仍在下载的数据包会被取消。已加载的资源保留，失败和取消的请求可以重试。浏览器发出的动态模块导入可能继续完成。

| 自研资源 | Brotli 字节 | gzip 兼容文件字节 | 解压后字节 |
| --- | ---: | ---: | ---: |
| classic-v2.bin.br | 725,606 | 1,060,299 | 2,103,539 |
| glove-v2.bin.br | 81,556 | 85,825 | 102,874 |

轨迹包覆盖 247 个公式变体和 257 套指法。解压后包含 16 字节文件头、629,223 字节索引和 1,474,300 字节二进制轨迹数据。手套由双手共享，解码后顶点、法线、蒙皮和索引缓冲共 440,064 字节。骨架和静止姿态随动态 JavaScript 模块加载。以上数字对应本次导出，不代表整个页面或 GPU 的内存占用。

## 替换算法

1. 在独立模块实现 [PlaybackProvider](./playback.ts)。异步准备数据后，返回包含 `duration`、`steps` 和同步方法 `sample(seconds)` 的对象。可参考 [自研算法](./classic/provider.ts)。
2. 在 [playback.ts](./playback.ts) 末尾把 `loadFingertricks` 指向新模块。需要在同一页面切换时，把选中的函数传给 `FingertrickStage` 的 `provider` 属性即可。保持函数引用稳定，切换函数会重新加载并回到起点。
3. [播放器](./player.ts) 处理倍速、单步、拖动和默认循环。[场景](./view/scene.ts) 只读取步骤与姿态，同一帧同时驱动魔方和双手。算法无需访问 DOM、相机或蓝牙设备。

## 时间和姿态约定

- 所有时间均为 1× 时间轴上的秒数，允许小数。传入毫秒时先除以 1000。默认算法将有限时间截到 `[0, duration]`，非有限值抛出 `RangeError`。任意顺序采样的结果一致，后续调用不能改写已返回的帧。
- `steps` 按时间排列，每步包含换握、准备和转动。第一步从 0 开始，最后一步的 `end` 为 `duration`。在两步的共同边界返回上一步的结束姿态。列表显示 `symbol`，公式用 `notation`，画面用实际旋转方向 `turn`，例如 `M'2`。
- `stepIndex` 从 0 开始。`turnProgress` 表示当前转动已完成的角度比例，换握时为 0，转完为 1。开头的 `G(...)` 设定首帧握姿，不占用播放时间。中途换握按原时序播放。末尾只有显式的 `G(...)` 才会继续换握，此时魔方保持末转完成的状态。循环停留期间保留最后一帧。
- `hands.L` 和 `hands.R` 各有手腕 `wrist` 和 25 个具名骨骼节点 `joints`。使用 [rest.json](./rest.json) 的局部坐标和命名，位置和缩放按 XYZ 排列，单位四元数按 XYZW 排列。场景按 [skeleton.json](./skeleton.json) 的层级和绑定矩阵变换到 Three.js 世界坐标。
- `steps[i].phases` 记录发力顺序，同一组内同时发力，组与组之间依次发力。`hand` 取 L 或 R，`digit` 为 0 时表示手腕，1 至 5 依次表示拇指到小指。播放器在回收动作结束后保留最终姿态两秒，停留时间不受倍速影响，单步播放仍停在该步末尾。
- `light` 可选，按左右手和手指名给出 0 到 1 的高亮强度。

## 更新自研资源

手套来自 Lab 的 `glove-refined.bin.br`。导出时将右手 U2 食指、中指的回收姿势和后续衔接写入动作包，网站直接采样。导出时须使用相互匹配的 Lab 源码、公式表和动作包。从项目根目录运行以下命令。

```sh
cd lab
npm run glove:paired
npm run check:glove
node --import tsx ../tools/export-fingertricks.mjs
```

如果使用独立的 Lab 检出目录，请在该目录中运行命令，并传入 `tools/export-fingertricks.mjs` 的绝对路径。脚本根据自身位置定位项目根目录，将 `classic-v2.bin.br`、`glove-v2.bin.br` 及对应的 gzip 兼容文件写入 `website/public/fingertricks/`。网站运行时不需要 Lab 服务。

在 website 目录运行 `node --test ../test/fingertrick-playback.test.mjs` 验证接口、公式覆盖、任意时间采样和循环行为。

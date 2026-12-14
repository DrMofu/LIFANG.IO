# 设置页 · 魔方显示

[第 1 版概念图](/Users/xinweidu/.codex/generated_images/01a271f8-18bc-7901-96b8-50e633ed7d50/exec-1b19c236-8bf1-4602-8a21-995209d85865.png) · [浏览器实测](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-desktop-initial.png) · [完整设置页](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-desktop-initial-overview.png)

## 对照范围

在 [本地设置页](http://localhost:3000/settings) 选用经典、默认配色一、黄顶绿前，开启背面投影，距离为 1.80。桌面视口为 1440 × 935 CSS px。

概念图尺寸为 1683 × 935 px，没有指定设备像素比。以卡片宽度为基准，图中约 1646 px 对应网页上的 782.83 CSS px，换算比例约为 2.10。概念图含外边距约合 800 × 445 CSS px。浏览器截图为 1600 × 896 px，按设备像素比 2 换算为 800 × 448 CSS px。对照时以卡片边缘对齐，排除画布外侧留白。

## 对照结果

- 两图中，预览、栏间距和设置区的宽度分别约为 374、22、355 CSS px 和 373、20、356 CSS px。卡片标题、四行设置、分隔线和投影控件顺序一致。
- 预览保留了浅蓝网格、黑底圆角贴纸、三组背面投影和单行六面色标。检查原尺寸截图可见色标与投影互不遮挡，三个下拉框的右侧箭头对齐。配色收起时只显示名称。
- 页面沿用全站标题、开关和实时 3D 渲染。标题和开关略小于概念图，实际投影轮廓较深，与练习时的显示一致。

## 修改与复查

1. 首轮在 375 × 667 视口发现页面滚动后预览上部被裁切。调整移动端滚动容器，让预览在卡片内吸顶，并将朝向菜单改为两列。
2. 复查时发现滚动 156 px 后，展开菜单的预览仍遮住部分样式按钮。为预览保留固定行高，打开菜单时缩小预览。在 [390 × 844](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-menu-390.png) 和 [320 × 568](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-menu-320.png) 视口复测，预览高度分别由 270 降至 219、190 降至 150 CSS px。预览上边缘停在 0，样式按钮和六个选项完整可见，菜单触发按钮位置保持不变。

## 验证记录

- 在应用内浏览器检查了卡片和菜单。独立 Browser 插件不可用，另以隔离的 Playwright 测试验证偏好保存、截图和小数视口。未发现页面控制台错误。
- 检查了经典与柔光互切、配色色样、顶面和前面联动、禁用相对色、投影开关、距离两端值和刷新后恢复。关闭投影时隐藏滑块，再次开启保留数值。另见[关闭投影](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-disabled.png)和[最大距离](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-max.png)。
- 对照[中屏](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-1024.png)、[手机](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-390.png)和[英文窄屏](/Users/xinweidu/.codex/visualizations/2026/12/14/01a271f8-18bc-7901-96b8-50e633ed7d50/appearance-en-320.png)。在 699、700、700.5、701、1239、1240、1240.5、1241 CSS px 下检查设置、练习、专项与公式页的导航、卡片、画布、按钮和公式目录。未见跨档错位或横向越界。
- TypeScript、ESLint、差异空白检查和 168 项自动化测试通过。未进行实体智能魔方连接测试。

没有待修复的 P0、P1 或 P2 问题。

final result: passed

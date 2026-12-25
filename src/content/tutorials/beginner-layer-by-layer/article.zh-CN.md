欢迎来到层先法教学！

层先法先复原魔方底层，再复原中间层，最后复原顶层。因为一层层复原，故名层先法。

本方法虽然步骤繁琐，但是公式量最少，最适合新手入门。

如果读者还不熟悉转动符号，请先看[认识魔方公式](/articles/basic-cube-notation)。

你可以在此调整本网站中魔方颜色和颜色朝向。推荐把黄色设置为顶面颜色。

<!-- tutorial-widget:orientation-settings -->

## 复原流程

<!-- tutorial-widget:solve-flow -->

## 第一步：底层小花

<!-- tutorial-widget:cube-stage {"check":"四片底色花瓣朝上","facelets":"XDXDUDXDXXXXXXXXXXXXXXXXXXXXXXXDXXXXXXXXLXXXXXXXXBXXXX","left":{"title":"四片花瓣","content":"底色贴纸都朝上","x":126,"y":71,"lineY":58},"right":{"title":"花心","content":"颜色为顶部颜色","x":150,"y":60,"lineY":95}} -->

假设魔方复原后，顶面是`face:U`，底面是`face:D`。第一步，我们要在顶面拼出一朵小花，花心是`face:U`，四片花瓣都是`face:D`。

把带底色`face:D`的棱块放在右手边，从对应的图开始，沿箭头把底色贴纸转到顶面。

<!-- tutorial-widget:cube-routes
{
  "title": "底层小花的五种转法",
  "base": { "U5": "U" },
  "nodes": [
    { "id": "top", "label": "顶层 · 朝右", "facelets": { "R2": "D" }, "highlight": "R2", "move": "R'", "next": "right" },
    { "id": "bottom", "label": "底层 · 朝右", "facelets": { "R8": "D" }, "highlight": "R8", "move": "R", "next": "right" },
    { "id": "right", "label": "中层 · 朝右", "facelets": { "R4": "D" }, "highlight": "R4", "move": "F'", "next": "up-front" },
    { "id": "up-front", "label": "底色朝上", "facelets": { "U8": "D" }, "highlight": "U8" },

    { "id": "down", "label": "底层 · 朝下", "facelets": { "D6": "D" }, "highlight": "D6", "cameraLatitude": -28, "move": "R", "next": "front" },
    { "id": "front", "label": "中层 · 朝前", "facelets": { "F6": "D" }, "highlight": "F6", "move": "R", "next": "up-right" },
    { "id": "up-right", "label": "底色朝上", "facelets": { "U6": "D" }, "highlight": "U6" }
  ]
}
-->

如果准备转入的顶层位置已经有底色`face:D`贴纸朝上，先转动顶层 `U`，把这片花瓣移开，让目标位置空出来，再把当前的底色块转上去，避免破坏已经拼好的花瓣。

<!-- tutorial-widget:cube-routes
{
  "title": "移开已有花瓣",
  "caption": "先转 U，把已有花瓣移开；再转 F'，将新的底色贴纸送上顶面。",
  "nodes": [
    {"id": "start", "label": "位置被占", "facelets": "XDXDUXXDXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", "highlight": "U8", "move": "U", "next": "align"},
    {"id": "align", "label": "空出位置", "facelets": "XDXDUDXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", "highlight": "R4", "move": "F'", "next": "done"},
    {"id": "done", "label": "补上花瓣", "facelets": "XDXDUDXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", "highlight": "U8"}
  ]
}
-->

## 第二步：底层十字

<!-- tutorial-widget:cube-stage {"check":"底棱侧色与中心对齐","facelets":"XXXXUXXXXXXXXRXXRXXXXXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":-28,"left":{"title":"底面十字","content":"四颗底棱与中心同色","x":127,"y":132,"lineY":133},"right":{"title":"四个侧面","content":"底棱与各自的中心同色","x":185,"y":112,"lineY":61}} -->

把小花的四颗棱块逐一转动到底层，同时确定对齐各自的侧面。

<!-- tutorial-widget:cube-routes
{
  "title": "对齐前面中心块",
  "nodes": [
    {"id": "start", "label": "右上棱", "facelets": "XXXXUDXXXXFXXXXXXXXXXXFXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX", "highlight": "U6", "move": "U", "next": "align"},
    {"id": "align", "label": "前面对齐", "facelets": "XXXXUXXDXXXXXXXXXXXFXXFXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX", "highlight": "F2", "move": "F2", "next": "done"},
    {"id": "done", "label": "前下棱", "facelets": "XXXXUXXXXXXXXXXXXXXXXXFXXFXXDXXDXXXXXXXXXXXXXXXXXXXXXX", "highlight": "D2", "cameraLatitude": -28}
  ]
}
-->

<!-- tutorial-widget:cube-routes
{
  "title": "对齐右面中心块",
  "nodes": [
    {"id": "start", "label": "前上棱", "facelets": "XXXXUXXDXXXXXRXXXXXRXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX", "highlight": "U8", "move": "U'", "next": "align"},
    {"id": "align", "label": "右面对齐", "facelets": "XXXXUDXXXXRXXRXXXXXXXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX", "highlight": "R2", "move": "R2", "next": "done"},
    {"id": "done", "label": "右下棱", "facelets": "XXXXUXXXXXXXXRXXRXXXXXXXXXXXXXXDDXXXXXXXXXXXXXXXXXXXXX", "highlight": "D6", "cameraLatitude": -28}
  ]
}
-->

1. 转动 `U`，让一片花瓣的侧面贴纸与下面的中心块同色。
2. 将这个侧面转 `180°`。将`face:D`贴纸移动到底部。
3. 对剩余花瓣重复此步骤。


## 第三步：复原底层

<!-- tutorial-widget:cube-stage {"check":"底面同色，底排对齐","facelets":"XXXXUXXXXXXXXRXRRRXXXXFXFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB","cameraLatitude":-28,"left":{"title":"整个底面","content":"九个格子同色","x":150,"y":142,"lineY":134},"right":{"title":"四个侧面","content":"最下排与中心同色","x":205,"y":123,"lineY":70}} -->

1. 在顶层找一颗带底色`face:D`贴纸贴纸的角块。
2. 转动顶层`U`，直到该角块左右两面的中心块颜色正好是本角块除`face:D`以外的颜色。

<!-- tutorial-widget:cube-routes
{
  "title": "三种底层角块朝向",
  "nodes": [
    {"id": "right", "label": "情况一 · 底色朝右", "facelets": "XXXXUXXXRDXXXRXXRXXXFXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX", "highlight": "R1", "move": "R U R' U'", "next": "done"},
    {"id": "front", "label": "情况二 · 底色朝前", "facelets": "XXXXUXXXFRXXXRXXRXXXDXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX", "highlight": "F3", "move": "(R U R' U') * 5", "next": "done"},
    {"id": "up", "label": "情况三 · 底色朝上", "facelets": "XXXXUXXXDFXXXRXXRXXXRXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX", "highlight": "U9", "move": "(R U R' U') * 3", "next": "done"},
    {"id": "done", "label": "角块归位", "facelets": "XXXXUXXXXXXXXRXRRXXXXXFXXFFXDDDDDXDXXXXXLXXLXXXXXBXXBX", "highlight": "D3", "cameraLatitude": -28}
  ]
}
-->

3. 连续使用公式 `R U R' U'` 直到角块到达底部。

若目标角块已经在底层，但位置或朝向不对，把它放在右前下方，做一次`R U R' U'`公式将它送到顶层，再重新摆位。

<!-- tutorial-widget:cube-routes
{
  "title": "把底层角块送回顶层",
  "caption": "底层角块朝向不对：先送回顶层，再重新摆位。",
  "nodes": [
    {"id": "start", "label": "朝向不对", "facelets": "XXXXUXXXXXXXXRXFRXXXXXFXXFDXDRDDDXDXXXXXLXXLXXXXXBXXBX", "highlight": "F9", "cameraLatitude": -28, "move": "R U R' U'", "next": "done"},
    {"id": "done", "label": "送回顶层", "facelets": "XXXXUXXXDFXXXRXXRXXXRXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX", "highlight": "U9"}
  ]
}
-->


## 第四步：复原中间层

<!-- tutorial-widget:cube-stage {"check":"四个侧面的下两排对齐","facelets":"XXXXUXXXXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB","left":{"title":"中层棱块","content":"两侧分别与中心块同色","x":96,"y":107,"lineY":55},"right":{"title":"四个侧面","content":"下两排与中心同色","x":185,"y":143,"lineY":131}} -->

在顶层找一颗不含顶面`face:U`的棱块。转动 `U`，直到满足如下两种情况中任意一种，然后使用公式复原棱块。

情况一：顶部颜色和右侧相同

<!-- tutorial-widget:cube-routes
{
  "title": "插入右前槽",
  "caption": "情况一：插入右前槽",
  "nodes": [
    {"id": "start", "label": "前上棱", "facelets": "XXXXUXXRXXXXXRXRRRXFXXFXFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB", "highlight": ["U8", "F2"], "move": "(U R U' R') (U' F' U F)", "next": "done"},
    {"id": "done", "label": "右前槽", "facelets": "XXXXUXXXXXXXRRXRRRXXXXFFFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB", "highlight": ["F6", "R4"]}
  ]
}
-->

情况二：顶部颜色和左侧相同

<!-- tutorial-widget:cube-routes
{
  "title": "插入左前槽",
  "caption": "情况二：插入左前槽",
  "nodes": [
    {"id": "start", "label": "前上棱", "facelets": "XXXXUXXLXXXXXRXRRRXFXXFXFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB", "highlight": ["U8", "F2"], "cameraLongitude": -35, "move": "(U' L' U L) (U F U' F')", "next": "done"},
    {"id": "done", "label": "左前槽", "facelets": "XXXXUXXXXXXXXRXRRRXXXFFXFFFDDDDDDDDDXXXXLLLLLXXXXBXBBB", "highlight": ["F4", "L6"], "cameraLongitude": -35}
  ]
}
-->

若目标棱块不在顶侧，使用`(U R U' R') (U' F' U F)`将目标棱块置换出来，再根据情况应用上述两种公式中的任意一种。

<!-- tutorial-widget:cube-routes
{
  "title": "取出右前槽的棱块",
  "caption": "目标棱块在右前槽但朝向不对：先送回顶层，再重新摆位。",
  "nodes": [
    {"id": "start", "label": "朝向不对", "facelets": "XXXXUXXXXXXXFRXRRRXXXXFRFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB", "highlight": ["F6", "R4"], "move": "(U R U' R') (U' F' U F)", "next": "done"},
    {"id": "done", "label": "送回顶层", "facelets": "XRXXUXXXXXXXXRXRRRXXXXFXFFFDDDDDDDDDXXXXLXLLLXFXXBXBBB", "highlight": "U2"}
  ]
}
-->



## 第五步：顶层十字

<!-- tutorial-widget:cube-stage {"check":"四颗顶棱的顶色朝上","facelets":"XUXUUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB","left":{"title":"四颗顶棱","content":"与顶面中心同色","x":128,"y":52,"lineY":44},"right":{"title":"四个顶角","content":"暂时不用管","x":194,"y":62,"lineY":112}} -->

从上往下看，先找到顶面的中心格和它上、下、左、右的四个格子。

<!-- tutorial-widget:top-cross-focus -->

接下来只看圈出的五个格子，看看哪些格子和中心格`face:U`同色。对照下图，找出对应的形状。如果已经拼成十字，直接进入第六步。

<!-- tutorial-widget:top-cross-flow -->

下面三种情况都用同一个公式 `F R U R' U' F'`。找到和你手中魔方对应的图，转动顶层摆成图中的样子，再按图往下做。

<!-- tutorial-widget:cube-routes
{
  "title": "从中心点到折角",
  "caption": "情况一：只有中心点。任选一个侧面朝前，做完公式后转 U2，把折角摆到左后方。",
  "nodes": [
    {"id": "start", "label": "中心点", "facelets": "XXXXUXXXXXUXRRRRRRXUXFFFFFFDDDDDDDDDXUXLLLLLLXUXBBBBBB", "highlight": "U5", "move": "F R U R' U' F'", "next": "align"},
    {"id": "align", "label": "右前折角", "facelets": "XXXXUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXUXLLLLLLXUXBBBBBB", "highlight": ["U6", "U8"], "move": "U2", "next": "done"},
    {"id": "done", "label": "左后折角", "facelets": "XUXUUXXXXXUXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB", "highlight": ["U2", "U4"]}
  ]
}
-->

<!-- tutorial-widget:cube-routes
{
  "title": "从折角到横线",
  "caption": "情况二：两颗顶棱相邻。把它们摆在中心块的左边和后边，做一次公式，得到横线。",
  "nodes": [
    {"id": "start", "label": "左后折角", "facelets": "XUXUUXXXXXUXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB", "highlight": ["U2", "U4"], "move": "F R U R' U' F'", "next": "done"},
    {"id": "done", "label": "横线", "facelets": "XXXUUUXXXXXXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXUXBBBBBB", "highlight": ["U4", "U6"]}
  ]
}
-->

<!-- tutorial-widget:cube-routes
{
  "title": "从横线到十字",
  "caption": "情况三：两颗顶棱相对。把一字横着摆，做一次公式，完成十字。",
  "nodes": [
    {"id": "start", "label": "横线", "facelets": "XXXUUUXXXXXXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXUXBBBBBB", "highlight": ["U4", "U6"], "move": "F R U R' U' F'", "next": "done"},
    {"id": "done", "label": "顶层十字", "facelets": "XUXUUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB", "highlight": ["U2", "U4", "U6", "U8"]}
  ]
}
-->

## 第六步：顶层棱块归位

<!-- tutorial-widget:cube-stage {"check":"顶棱侧色与中心对齐","facelets":"XUXUUUXUXXRXRRRRRRXFXFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB","left":{"title":"顶面","content":"保留完整的十字","x":128,"y":52,"lineY":44},"right":{"title":"四个侧面","content":"顶棱与各自的中心同色","x":185,"y":94,"lineY":111}} -->

看每个侧面最上排的中间一格，和下面的中心块同色就算对齐。若对齐的顶棱少于两颗，每次转一下 `U`，直到有两颗或四颗对齐。四颗都对齐就直接进入第七步。

保持顶面朝上，水平转动**整个魔方**，把已经对齐的两颗顶棱摆到蓝圈标出的位置。从上往下看，图的下方是朝向你的正面。

<!-- tutorial-widget:top-edge-alignment -->

<!-- tutorial-widget:cube-routes
{
  "title": "相对的两颗顶棱对齐",
  "caption": "情况一：两颗相对。把对齐的两颗放在前面和后面，做完公式，前面和右面就对齐了。",
  "nodes": [
    {"id": "start", "label": "前后对齐", "facelets": "XUXUUUXUXXFXBBBBBBXRXRRRRRRDDDDDDDDDXBXFFFFFFXLXLLLLLL", "highlight": "F2", "move": "R U R' U R U2 R'", "next": "done"},
    {"id": "done", "label": "前右对齐", "facelets": "XUXUUUXUXXBXBBBBBBXRXRRRRRRDDDDDDDDDXLXFFFFFFXFXLLLLLL", "highlight": ["F2", "R2"]}
  ]
}
-->

此时水平转动整个魔方，让原来的前面朝右、右面朝后，就变成了情况二。

<!-- tutorial-widget:cube-routes
{
  "title": "相邻的两颗顶棱对齐",
  "caption": "情况二：两颗相邻。把对齐的两颗放在后面和右面，做完公式再转 U，四颗顶棱就都对齐了。",
  "nodes": [
    {"id": "start", "label": "后右对齐", "facelets": "XUXUUUXUXXRXRRRRRRXLXFFFFFFDDDDDDDDDXFXLLLLLLXBXBBBBBB", "highlight": "R2", "move": "R U R' U R U2 R'", "next": "align"},
    {"id": "align", "label": "调整顶层", "facelets": "XUXUUUXUXXFXRRRRRRXLXFFFFFFDDDDDDDDDXBXLLLLLLXRXBBBBBB", "move": "U", "next": "done"},
    {"id": "done", "label": "四棱对齐", "facelets": "XUXUUUXUXXRXRRRRRRXFXFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB", "highlight": ["F2", "R2"]}
  ]
}
-->

## 第七步：顶层角块归位

<!-- tutorial-widget:cube-stage {"check":"三色对应中心，朝向不限","facelets":"UUUUUUFUFURRRRRRRRLFRFFFFFFDDDDDDDDDLLULLLLLLBBBBBBBBB","left":{"title":"核对位置","content":"角块的三种颜色与周围三个中心块的颜色相同","x":150,"y":86,"lineY":46},"right":{"title":"暂不管朝向","content":"顶色贴纸可以朝向侧面","x":162,"y":106,"lineY":122}} -->

以上图的右前上角为例，这颗角块有顶面`face:U`、正面`face:F`和右面`face:R`这三种颜色，所以位置正确。用同样的方法检查另外三颗顶角。

如果四颗都在正确的位置，直接进入第八步。检查和摆位时只转动整个魔方，**不要单独转动顶层**。

<!-- tutorial-widget:cube-routes
{
  "title": "找到位置正确的顶角",
  "caption": "情况一：没有一颗位置正确。任选一个侧面朝前，做一次公式。图中左前上角的位置就对了。",
  "nodes": [
    {"id": "start", "label": "都未归位", "facelets": "UURUUUUULBBBBBBBBBFRURRRRRRDDDDDDDDDRFLFFFFFFULFLLLLLL", "cameraLongitude": -35, "move": "U R U' L' U R' U' L", "next": "done"},
    {"id": "done", "label": "左前角归位", "facelets": "BULUUUFULBBFBBBBBBURURRRRRRDDDDDDDDDRFRFFFFFFULULLLLLL", "highlight": ["U7", "F1", "L3"], "cameraLongitude": -35}
  ]
}
-->

找到一颗位置正确的顶角，水平转动整个魔方，把它放在右前上方。

<!-- tutorial-widget:cube-routes
{
  "title": "保持右前角不动",
  "caption": "情况二：只有一颗位置正确。右前上角保持原位，另外三颗顶角循环换位。",
  "nodes": [
    {"id": "start", "label": "右前角归位", "facelets": "LULUUUBUFURURRRRRRRFRFFFFFFDDDDDDDDDULULLLLLLBBFBBBBBB", "highlight": ["U9", "R1", "F3"], "move": "U R U' L' U R' U' L", "next": "done"},
    {"id": "done", "label": "四角归位", "facelets": "UUUUUUFUFURRRRRRRRLFRFFFFFFDDDDDDDDDLLULLLLLLBBBBBBBBB", "highlight": ["U9", "R1", "F3"]}
  ]
}
-->

如果做完后仍然只有右前上角的位置正确，保持握法不变，再做一次相同的公式。

## 第八步：翻正顶层角块

<!-- tutorial-widget:cube-stage {"check":"六个面各自同色","facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB","left":{"title":"四个顶角","content":"顶色贴纸都朝上","x":150,"y":86,"lineY":47},"right":{"title":"六个面","content":"每面九格都与中心同色","x":185,"y":120,"lineY":127}} -->

水平转动整个魔方，把一颗顶色`face:U`贴纸没有朝上的角块放在右前上方。从现在起，**始终让同一个面朝前**。

重复 `R' D' R D`，直到右前上角的顶色贴纸朝上。贴纸朝右时做两组，朝前时做四组。每组都要做完最后一个 `D`。

<!-- tutorial-widget:cube-routes
{
  "title": "翻正第一颗顶角",
  "caption": "第一颗：顶色贴纸朝右，连续做两组。",
  "nodes": [
    {"id": "start", "label": "顶色朝右", "facelets": "UUUUUUFUFURRRRRRRRLFRFFFFFFDDDDDDDDDLLULLLLLLBBBBBBBBB", "highlight": "R1", "move": "(R' D' R D) * 2", "next": "done"},
    {"id": "done", "label": "顶色朝上", "facelets": "UUUUUUFUURRRRRRDBDLFFFFDFFRDDFDDDLFBLLULLLBLLBBBBBBRRD", "highlight": "U9"}
  ]
}
-->

这时前两层会暂时被打乱，先不用管。**只转动顶层**，把下一颗需要翻正的角块送到右前上方。

<!-- tutorial-widget:cube-routes
{
  "title": "移动下一颗顶角",
  "cameraLongitude": -35,
  "caption": "从左前方看，转 U' 后，这颗角块的顶色贴纸从左面转到正面。",
  "nodes": [
    {"id": "start", "label": "左前上角", "facelets": "UUUUUUFUURRRRRRDBDLFFFFDFFRDDFDDDLFBLLULLLBLLBBBBBBRRD", "highlight": "L3", "move": "U'", "next": "done"},
    {"id": "done", "label": "右前上角", "facelets": "UUUUUUUUFLFFRRRDBDLLUFFDFFRDDFDDDLFBBBBLLLBLLRRRBBBRRD", "highlight": "F3"}
  ]
}
-->

<!-- tutorial-widget:cube-routes
{
  "title": "翻正第二颗顶角",
  "caption": "第二颗：顶色贴纸朝前，连续做四组。",
  "nodes": [
    {"id": "start", "label": "顶色朝前", "facelets": "UUUUUUUUFLFFRRRDBDLLUFFDFFRDDFDDDLFBBBBLLLBLLRRRBBBRRD", "highlight": "F3", "move": "(R' D' R D) * 4", "next": "done"},
    {"id": "done", "label": "顶色朝上", "facelets": "UUUUUUUUUFFFRRRRRRLLLFFFFFFDDDDDDDDDBBBLLLLLLRRRBBBBBB", "highlight": "U9"}
  ]
}
-->

如果还有顶色贴纸朝向侧面，继续用同样的方法逐颗翻正。等整个顶面同色后，转动顶层，让四个侧面与各自的中心块对齐。

<!-- tutorial-widget:cube-routes
{
  "title": "对齐顶层",
  "caption": "图中最后转一次 U，魔方就复原了。",
  "nodes": [
    {"id": "start", "label": "侧面未对齐", "facelets": "UUUUUUUUUFFFRRRRRRLLLFFFFFFDDDDDDDDDBBBLLLLLLRRRBBBBBB", "highlight": ["F2", "R2"], "move": "U", "next": "done"},
    {"id": "done", "label": "复原完成", "facelets": "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB", "highlight": ["F2", "R2"]}
  ]
}
-->

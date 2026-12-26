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

把小花的四颗棱块逐一转动到底层，且对齐各自的侧面。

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

## 第六步：顶层角块归位

<!-- tutorial-widget:cube-stage {"check":"三色对应中心，朝向不限","facelets":"UUUUUUFUFUFRRRRRRRLLRFFFFFFDDDDDDDDDLRULLLLLLBBBBBBBBB","left":{"title":"看位置","content":"三种颜色对应三个中心块","x":150,"y":42,"lineY":46},"right":{"title":"不看朝向","content":"顶色可以朝向侧面","x":162,"y":106,"lineY":122}} -->

任选一颗顶角，转动顶层，直到它的三种颜色和旁边三个中心块的颜色一样。暂时不用管顶棱。

比如上图左后方的角块，带有顶面`face:U`、左面`face:L`和后面`face:B`这三种颜色，就算归位了。顶色贴纸不一定要朝上。

再看另外三颗。**四颗都归位**就进入第七步。**只有一颗归位**，就水平转动整个魔方，把它放在**俯视图的左上角**，也就是离你较远的左后方。

接下来用 [PLL 的 Aa 公式一](/formulas/pll/aa-perm)。开头的 `x'` 是把整个魔方往自己这边翻，让原来的顶面朝向你。最后的 `x` 再把它翻回去。

<!-- tutorial-widget:cube-routes
{
  "title": "固定左后上角，循环移动另外三颗顶角",
  "cameraLatitude": 60,
  "cameraLongitude": 0,
  "nodes": [
    {"id": "start", "label": "固定左后角", "facelets": "UUFUUUUUFLFRRRRRRRBLUFFFFFFDDDDDDDDDLRRLLLLLLUBBBBBBBB", "highlight": "U1", "move": {"pll": "pll-aa-1"}, "next": "done"},
    {"id": "done", "label": "四角归位", "facelets": "UUUUUUFUFUFRRRRRRRLLRFFFFFFDDDDDDDDDLRULLLLLLBBBBBBBBB", "highlight": "U1"}
  ]
}
-->

做完后，蓝框里的角块还在原位，另外三颗顶角循环换位。如果仍然只有一颗归位，保持握法不变，再做一次。

**如果恰好两颗归位**，先把其中一颗放在左后方。从上往下看，蓝圈表示已经归位的顶角。

<!-- tutorial-widget:top-corner-alignment -->

这样就只剩一颗归位。水平转动整个魔方，把这颗顶角放在左后方，再做一次 Aa 公式。

## 第七步：翻正顶层角块

<!-- tutorial-widget:cube-stage {"check":"顶面同色，四角对齐","facelets":"UUUUUUUUURFRRRRRRRFLFFFFFFFDDDDDDDDDLRLLLLLLLBBBBBBBBB","left":{"title":"整个顶面","content":"九格都与中心同色","x":150,"y":86,"lineY":46},"right":{"title":"四个侧面","content":"顶排两端与中心同色","x":162,"y":106,"lineY":122}} -->

上一步，四颗顶角都到了正确的位置，但有的还歪着。从上往下看，哪个角和中心格`face:U`颜色不一样，就把它翻正。如果顶面已经同色，直接进入第八步。

**先挑一颗来翻。** 保持顶面朝上，水平转动整个魔方，让这颗角块来到靠近你的右上角，也就是下图蓝框的位置。记住正对着你的中心块，接下来一直让它朝向你。

**先做两遍，再看一眼。** 在这颗角块上找到和顶面中心同色的贴纸`face:U`，记住它在哪一面。把 `R' D' R D` 连做 2 遍。四个动作做完才算一遍，别漏掉最后一个 `D`。

如果贴纸原来在**右面**，做完 2 遍就朝上了。这颗已经翻好了，停在这里。

<!-- tutorial-widget:cube-routes
{
  "title": "顶色朝右时做两组",
  "nodes": [
    {"id": "start", "label": "顶色朝右", "facelets": "UUUUUUFUFUFRRRRRRRLLRFFFFFFDDDDDDDDDLRULLLLLLBBBBBBBBB", "highlight": "R1", "move": "(R' D' R D) * 2", "next": "done"},
    {"id": "done", "label": "顶色朝上", "facelets": "UUUUUUFUURFRRRRDBDLLFFFDFFRDDFDDDLFBLRULLLBLLBBBBBBRRD", "highlight": "U9"}
  ]
}
-->

如果贴纸原来在**正对你的这一面**，做完 2 遍后它会转到右面。再做 2 遍，一共 4 遍，它就朝上了。

<!-- tutorial-widget:cube-routes
{
  "title": "顶色朝前时做四组",
  "nodes": [
    {"id": "start", "label": "顶色朝前", "facelets": "UUUUUUUUFLLFRRRDBDLRUFFDFFRDDFDDDLFBBBBLLLBLLRFRBBBRRD", "highlight": "F3", "move": "(R' D' R D) * 4", "next": "done"},
    {"id": "done", "label": "顶色朝上", "facelets": "UUUUUUUUUFLFRRRRRRLRLFFFFFFDDDDDDDDDBBBLLLLLLRFRBBBBBB", "highlight": "U9"}
  ]
}
-->

**换下一颗时，只转最上面一层。** 下面两层看起来可能乱了，先别去修。让刚才的中心块继续朝向你，把下一颗歪着的角块转到同一个右上角。比如要把左前方那颗移过来，只需转一下 `U'`。

每换一颗，都在这个位置重复上面的做法。等顶面九格都同色了，下面两层也会恢复原样。

最后，转动顶层，让正面最上排的左右两格都和正面中心块同色。中间那一格如果颜色不同，留到第八步再处理。

## 第八步：顶层棱块归位

<!-- tutorial-widget:cube-stage {"check":"六个面各自同色","facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB","left":{"title":"四颗顶棱","content":"侧面颜色与各自的中心同色","x":114,"y":94,"lineY":55},"right":{"title":"六个面","content":"每面九格都同色","x":185,"y":120,"lineY":122}} -->

看四个侧面最上排的中间一格。和下面的中心块同色，就算这颗顶棱归位了。四颗都归位，魔方就复原了。

这一步用 [PLL 的 Ub 公式二](/formulas/pll/ub-perm)，只转右面 `R` 和顶面 `U`。

**有一颗归位**，水平转动整个魔方，把它放在下图蓝框标出的后方。

**一颗都没归位**，任选一个侧面朝前，先做一次下面的公式，再把归位的那颗摆到后面。

<!-- tutorial-widget:cube-routes
{
  "title": "固定后面的顶棱，循环移动另外三颗顶棱",
  "nodes": [
    {"id": "start", "label": "后面已对齐", "facelets": "UUUUUUUUURFRRRRRRRFLFFFFFFFDDDDDDDDDLRLLLLLLLBBBBBBBBB", "highlight": "U2", "move": {"pll": "pll-ub-2"}, "next": "done"},
    {"id": "done", "label": "四棱归位", "facelets": "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB", "highlight": ["F2", "R2"]}
  ]
}
-->

做完后如果还有三颗没归位，保持握法不变，再做一次。这时六个面就各自同色了。

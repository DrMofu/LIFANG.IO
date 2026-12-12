欢迎来到层先法教学！

层先法先复原魔方底层，再复原中间层，最后复原顶层。因为一层层复原，故名层先法。

本方法虽然步骤繁琐，但是公式量最少，最适合新手入门。

如果读者还不熟悉转动符号，请先看[认识魔方公式](/articles/认识魔方公式)。

你可以在此调整本网站中魔方颜色和颜色朝向。推荐把黄色设置为顶面颜色。

<!-- tutorial-widget:orientation-settings -->

## 复原流程

<!-- tutorial-widget:solve-flow -->

## 第一步：底层小花

本步目标：把四个底色`face:D`棱块移动到顶部。

<!-- tutorial-widget:cube-stage {"title":"底层小花","items":[{"title":"本阶段目标","content":"四张底面贴纸朝上","facelets":"XDXDUDXDXXXXXXXXXXXXXXXXXXXXXXXDXXXXXXXXLXXXXXXXXBXXXX"}]} -->

找到一个带底面`face:D`的棱块，旋转魔方，将其放到我们右手侧，然后按它所在的位置处理，最终使得`face:D`面冲上：

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R'","F'"],"content":"情况一：顶层棱块，底面贴纸朝右"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["F'"],"content":"情况二：中层棱块，底面贴纸朝右"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXXXXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R"],"content":"情况三：中层棱块，底面贴纸朝前"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R","F'"],"content":"情况四：底层棱块，底面贴纸朝右"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXXXXXXXXXXXXXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":-28,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R","R"],"content":"情况五：底层棱块，底面贴纸朝下"} -->

上述五种情况无需死记硬背，理解后可以自由灵活运用。

如果准备转入的顶层位置已经有底色`face:D`贴纸朝上，先转动顶层 `U`，把这片花瓣移开，让目标位置空出来，再把当前的底色块转上去，避免破坏已经拼好的花瓣。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XDXDUXXDXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XDXDUDXXXXXXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XDXDUDXDXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["U","F'"],"content":"先转 U，把已有花瓣移开；再转 F'，将新的底色贴纸送上顶面。"} -->

## 第二步：底层十字

<!-- tutorial-widget:cube-stage {"title":"底层十字","items":[{"title":"本阶段目标","content":"底面组成十字，四颗底棱的侧面贴纸与各自中心同色。","facelets":"XXXXUXXXXXXXXRXXRXXXXXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":-28}]} -->

把小花的四颗棱块逐一转动到底层，同时确定对齐各自的侧面。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUDXXXXFXXXXXXXXXXXFXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXDXXXXXXXXXXXFXXFXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXXXXXXXXXXXFXXFXXDXXDXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":-28,"cameraLongitude":35}],"transitions":["U","F2"]} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXDXXXXXRXXXXXRXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUDXXXXRXXRXXXXXXXXXXXXXXXXXDXXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXXRXXRXXXXXXXXXXXXXXDDXXXXXXXXXXXXXXXXXXXXX","cameraLatitude":-28,"cameraLongitude":35}],"transitions":["U'","R2"]} -->

1. 转动 `U`，让一片花瓣的侧面贴纸与下面的中心块同色。
2. 将这个侧面转 `180°`。将`face:D`贴纸移动到底部。
3. 对剩余花瓣重复此步骤。


## 第三步：复原底层

<!-- tutorial-widget:cube-stage {"title":"底层","items":[{"title":"本阶段目标","content":"底面完整，四个侧面的最下排与各自中心同色。","facelets":"XXXXUXXXXXXXXRXRRRXXXXFXFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB","cameraLatitude":-28}]} -->

本步目标是把底部完全复原。

1. 在顶层找一颗带底色`face:D`贴纸贴纸的角块。
2. 转动顶层`U`，直到该角块左右两面的中心块颜色正好是本角块除`face:D`以外的颜色。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXRDXXXRXXRXXXFXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXXRXRRXXXXXFXXFFXDDDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":-28,"cameraLongitude":35}],"transitions":["R U R' U'"],"content":"情况一：底面贴纸朝右"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXFRXXXRXXRXXXDXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXXRXRRXXXXXFXXFFXDDDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":-28,"cameraLongitude":35}],"transitions":["(R U R' U') * 5"],"content":"情况二：底面贴纸朝前"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXDFXXXRXXRXXXRXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXXRXRRXXXXXFXXFFXDDDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":-28,"cameraLongitude":35}],"transitions":["(R U R' U') * 3"],"content":"情况三：底面贴纸朝上"} -->

3. 连续使用公式 `R U R' U'` 直到角块到达底部。

若目标角块已经在底层，但位置或朝向不对，把它放在右前下方，做一次`R U R' U'`公式将它送到顶层，再重新摆位。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXXXXRXFRXXXXXFXXFDXDRDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":-28,"cameraLongitude":35},{"facelets":"XXXXUXXXDFXXXRXXRXXXRXFXXFXXDXDDDXDXXXXXLXXLXXXXXBXXBX","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R U R' U'"],"content":"底层角块朝向不对：先送回顶层，再重新摆位。"} -->


## 第四步：复原中间层

<!-- tutorial-widget:cube-stage {"title":"前两层","items":[{"title":"本阶段目标","content":"底层保留完整，四个侧面的下两排已复原。","facelets":"XXXXUXXXXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"}]} -->

在顶层找一颗不含顶面`face:U`的棱块。转动 `U`，直到满足如下两种情况中任意一种，然后使用公式复原棱块。

情况一：顶部颜色和右侧相同

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXRXXXXXRXRRRXFXXFXFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XXXXUXXXXXXXRRXRRRXXXXFFFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB","cameraLatitude":25,"cameraLongitude":35}],"transitions":["(U R U' R') (U' F' U F)"],"content":"情况一：插入右前槽"} -->

情况二：顶部颜色和左侧相同

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXLXXXXXRXRRRXFXXFXFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB","cameraLatitude":25,"cameraLongitude":-35},{"facelets":"XXXXUXXXXXXXXRXRRRXXXFFXFFFDDDDDDDDDXXXXLLLLLXXXXBXBBB","cameraLatitude":25,"cameraLongitude":-35}],"transitions":["(U' L' U L) (U F U' F')"],"content":"情况二：插入左前槽"} -->

若目标棱块不在顶侧，使用`(U R U' R') (U' F' U F)`将目标棱块置换出来，再根据情况应用上述两种公式中的任意一种。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXXXFRXRRRXXXXFRFFFDDDDDDDDDXXXXLXLLLXXXXBXBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XRXXUXXXXXXXXRXRRRXXXXFXFFFDDDDDDDDDXXXXLXLLLXFXXBXBBB","cameraLatitude":25,"cameraLongitude":35}],"transitions":["(U R U' R') (U' F' U F)"],"content":"目标棱块在右前槽但朝向不对：先送回顶层，再重新摆位。"} -->



## 第五步：顶层十字

<!-- tutorial-widget:cube-stage {"title":"顶层十字","items":[{"title":"本阶段目标","content":"四张顶面贴纸朝上，棱块的侧面贴纸可以暂时不对齐。","facelets":"XUXUUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"}]} -->

只看四颗顶棱的顶面贴纸，不看角块。已经是十字就跳到第六步；否则按下图摆好顶层。

<!-- tutorial-widget:cube-stage {"title":"顶层十字的三种待处理形状","items":[{"title":"中心点","content":"四颗顶棱都没有顶面贴纸朝上，先做一次公式。","facelets":"XXXXUXXXXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"},{"title":"折角","content":"从上方看，两张顶面贴纸放在后、左。","facelets":"XUXUUXXXXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"},{"title":"一字","content":"两张顶面贴纸放在左、右，横着摆。","facelets":"XXXUUUXXXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"}]} -->

- **一字：** 两张顶面贴纸放在左、右，横着摆。
- **折角：** 两张顶面贴纸放在后、左，从上方看是 `┌`。
- **中心点：** 四颗顶棱都没有顶面贴纸朝上，先从任意方向做一次。

<!-- tutorial-widget:algorithm-player {"title":"顶层十字","algorithm":"F R U R' U' F'","note":"一字横放，折角放在后、左。做完一次，重新看形状并摆位，再决定是否继续。"} -->

四张顶面贴纸全部朝上，十字就完成了。这一步不要求棱块的侧面贴纸对齐中心。

## 第六步：顶层棱块归位

<!-- tutorial-widget:cube-stage {"title":"顶层棱块归位","items":[{"title":"本阶段目标","content":"顶层保留十字，四颗顶棱的侧面贴纸与中心同色。","facelets":"XUXUUUXUXXRXRRRRRRXFXFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB"}]} -->

转动 `U`，找出最多能同时对齐中心的顶棱。四颗都对齐就跳到第七步；未完成时，总能找到两颗对齐。

<!-- tutorial-widget:cube-stage {"title":"顶棱侧面的两种对齐情况","items":[{"title":"相邻两颗对齐","content":"图中前、右已对齐。水平转动整颗魔方，把它们移到后、右再做公式。","facelets":"XUXUUUXUXXRXRRRRRRXFXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"},{"title":"相对两颗对齐","content":"先做一次公式，再转 U 找到相邻的一对。","facelets":"XUXUUUXUXXXXRRRRRRXFXFFFFFFDDDDDDDDDXXXLLLLLLXBXBBBBBB"}]} -->

- **两颗相邻：** 水平转动整颗魔方，把已对齐的两颗放在后面和右面，做下面的公式。
- **两颗相对：** 先从任意正面做一次公式，再转 `U` 检查。此时可找到相邻的一对，按上一种情况重新摆位。

<!-- tutorial-widget:algorithm-player {"title":"顶棱换位","algorithm":"R U R' U R U2 R'","setupAlgorithm":"U' R U2 R' U' R U' R'","note":"后、右两颗顶棱已对齐中心。公式做完后还要转动 U，使四颗顶棱与中心对齐；演示停在这次对齐之前。"} -->

每做完一次，先试 `U`、`U'` 或 `U2` 对齐，再判断是否需要重做。顶角的变化留到下一步处理。

## 第七步：顶层角块归位

<!-- tutorial-widget:cube-stage {"title":"顶层角块归位","items":[{"title":"本阶段目标","content":"每颗角都属于所在的角槽，顶面贴纸还可能朝向侧面。","facelets":"LURUUUFUFURBRRRRRRLFRFFFFFFDDDDDDDDDBLULLLLLLUBUBBBBBB"}]} -->

看角块的三张贴纸是否与周围三个中心同色，先不要求顶面贴纸朝上。

<!-- tutorial-widget:cube-stage {"title":"顶角的位置与朝向","items":[{"title":"位置正确，朝向未正","content":"右前上角的三张贴纸与周围三个中心同色，只需要翻正。","facelets":"XUXUUUXUFURXRRRRRRXFRFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB"},{"title":"朝上也可能放错位置","content":"这颗角块属于后、右两个中心之间，不能留在右前角。","facelets":"XUXUUUXUUBRXRRRRRRXFRFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB"}]} -->

找到一颗位置正确的顶角，水平转动整颗魔方，把它放在右前上方。做下面的公式，让其余三颗顶角循环换位。

<!-- tutorial-widget:algorithm-player {"title":"顶角换位","algorithm":"U R U' L' U R' U' L","note":"位置正确的顶角放在右前上方；它会留在原位，其余三颗顶角换位，四颗顶棱不变。"} -->

做完后重新检查。若仍只有右前上角的位置正确，保持握法再做一次。若一开始没有任何正确角，从任意正面做一次，再找正确角摆位。

这一步不要单独转 `U`，否则会把已对齐的顶棱一起移走。四颗顶角都在正确的角槽后，进入最后一步。

## 第八步：翻正顶层角块

<!-- tutorial-widget:cube-stage {"title":"复原完成","items":[{"title":"本阶段目标","content":"六个面分别与各自的中心块同色。","facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"}]} -->

固定正面，把一颗顶面贴纸未朝上的顶角放到右前上方。

<!-- tutorial-widget:cube-stage {"title":"翻正顶层角块","items":[{"title":"处理右前上角","content":"固定正面，先翻正这颗角；再只转 U 换下一颗。","facelets":"LURUUUFUFURBRRRRRRLFRFFFFFFDDDDDDDDDBLULLLLLLUBUBBBBBB"}]} -->

1. 对右前上角重复 `R' D' R D`，直到它的顶面贴纸朝上。每组四步必须做完整。
2. **只转动 `U`**，把下一颗未翻正的顶角送到右前上方。保持整颗魔方的朝向不变。
3. 继续处理其余顶角；全部翻正后，转动 `U` 对齐四个侧面。

中途底层和中层会被打乱。不要改握法，也不要回头修它们；四颗顶角都按同一方向处理完，前两层会一起恢复。

下面演示翻正第一颗顶角：连续做两组，直到它的顶面贴纸朝上。此时前两层尚未恢复，要继续按上面的步骤处理其余顶角。

<!-- tutorial-widget:algorithm-player {"title":"翻正一颗顶角","algorithm":"R' D' R D R' D' R D","setupAlgorithm":"U D' R' D R D' R' D R D' R' D R D' R' D R U' D' R' D R D' R' D R","note":"本例连续做两组四步，翻正右前上角。接下来只转 U 换下一颗角，不能转整颗魔方或提前修复底层。"} -->

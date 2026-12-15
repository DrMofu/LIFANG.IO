欢迎来到层先法教学！

层先法先复原魔方底层，再复原中间层，最后复原顶层。因为一层层复原，故名层先法。

本方法虽然步骤繁琐，但是公式量最少，最适合新手入门。

如果读者还不熟悉转动符号，请先看[认识魔方公式](/articles/basic-cube-notation)。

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

<!-- tutorial-widget:cube-stage {"title":"顶层十字","items":[{"title":"本阶段目标","content":"四颗顶棱的顶色贴纸朝上，与中心块组成十字。","facelets":"XUXUUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"}]} -->

从上往下看，找出顶色`face:U`贴纸朝上的棱块，先不管角块。如果已经拼成十字，直接进入第六步。

下面三种情况都用同一个公式 `F R U R' U' F'`。找到和你手中魔方对应的图，转动顶层摆成图中的样子，再按图往下做。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXXUXXXXXUXRRRRRRXUXFFFFFFDDDDDDDDDXUXLLLLLLXUXBBBBBB"},{"facelets":"XXXXUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXUXLLLLLLXUXBBBBBB"},{"facelets":"XUXUUXXXXXUXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"}],"transitions":["F R U R' U' F'","U2"],"content":"情况一：只有中心点。任选一个侧面朝前，做完公式后转 U2，把折角摆到左后方。"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XUXUUXXXXXUXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"},{"facelets":"XXXUUUXXXXXXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXUXBBBBBB"}],"transitions":["F R U R' U' F'"],"content":"情况二：两颗顶棱相邻。把它们摆在中心块的左边和后边，做一次公式，得到横线。"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XXXUUUXXXXXXRRRRRRXUXFFFFFFDDDDDDDDDXXXLLLLLLXUXBBBBBB"},{"facelets":"XUXUUUXUXXXXRRRRRRXXXFFFFFFDDDDDDDDDXXXLLLLLLXXXBBBBBB"}],"transitions":["F R U R' U' F'"],"content":"情况三：两颗顶棱相对。把一字横着摆，做一次公式，完成十字。"} -->

## 第六步：顶层棱块归位

<!-- tutorial-widget:cube-stage {"title":"顶层棱块归位","items":[{"title":"本阶段目标","content":"保留顶层十字，四颗顶棱的侧面贴纸与各自的中心块同色。","facelets":"XUXUUUXUXXRXRRRRRRXFXFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB"}]} -->

看每个侧面最上排的中间一格，和下面的中心块同色就算对齐。若对齐的顶棱少于两颗，每次转一下 `U`，直到有两颗或四颗对齐。四颗都对齐就直接进入第七步。

保持顶面朝上，水平转动**整个魔方**，把已经对齐的两颗顶棱摆到下图的位置。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XUXUUUXUXXFXBBBBBBXRXRRRRRRDDDDDDDDDXBXFFFFFFXLXLLLLLL","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XUXUUUXUXXBXBBBBBBXRXRRRRRRDDDDDDDDDXLXFFFFFFXFXLLLLLL","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R U R' U R U2 R'"],"content":"情况一：两颗相对。把对齐的两颗放在前面和后面，做完公式，前面和右面就对齐了。"} -->

此时水平转动整个魔方，让原来的前面朝右、右面朝后，就变成了情况二。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"XUXUUUXUXXRXRRRRRRXLXFFFFFFDDDDDDDDDXFXLLLLLLXBXBBBBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XUXUUUXUXXFXRRRRRRXLXFFFFFFDDDDDDDDDXBXLLLLLLXRXBBBBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"XUXUUUXUXXRXRRRRRRXFXFFFFFFDDDDDDDDDXLXLLLLLLXBXBBBBBB","cameraLatitude":25,"cameraLongitude":35}],"transitions":["R U R' U R U2 R'","U"],"content":"情况二：两颗相邻。把对齐的两颗放在后面和右面，做完公式再转 U，四颗顶棱就都对齐了。"} -->

## 第七步：顶层角块归位

<!-- tutorial-widget:cube-stage {"title":"顶层角块归位","items":[{"title":"本阶段目标","content":"每颗顶角的三种颜色与它周围三个中心块的颜色相同。顶色贴纸可以朝向侧面。","facelets":"UUUUUUFUFURRRRRRRRLFRFFFFFFDDDDDDDDDLLULLLLLLBBBBBBBBB"}]} -->

以上图的右前上角为例，这颗角块有顶面`face:U`、正面`face:F`和右面`face:R`这三种颜色，所以位置正确。用同样的方法检查另外三颗顶角。

如果四颗都在正确的位置，直接进入第八步。检查和摆位时只转动整个魔方，**不要单独转动顶层**。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"UURUUUUULBBBBBBBBBFRURRRRRRDDDDDDDDDRFLFFFFFFULFLLLLLL","cameraLatitude":25,"cameraLongitude":-35},{"facelets":"BULUUUFULBBFBBBBBBURURRRRRRDDDDDDDDDRFRFFFFFFULULLLLLL","cameraLatitude":25,"cameraLongitude":-35}],"transitions":["U R U' L' U R' U' L"],"content":"情况一：没有一颗位置正确。任选一个侧面朝前，做一次公式。图中左前上角的位置就对了。"} -->

找到一颗位置正确的顶角，水平转动整个魔方，把它放在右前上方。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"LULUUUBUFURURRRRRRRFRFFFFFFDDDDDDDDDULULLLLLLBBFBBBBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"UUUUUUFUFURRRRRRRRLFRFFFFFFDDDDDDDDDLLULLLLLLBBBBBBBBB","cameraLatitude":25,"cameraLongitude":35}],"transitions":["U R U' L' U R' U' L"],"content":"情况二：只有一颗位置正确。右前上角保持原位，另外三颗顶角交换位置。"} -->

如果做完后仍然只有右前上角的位置正确，保持握法不变，再做一次相同的公式。

## 第八步：翻正顶层角块

<!-- tutorial-widget:cube-stage {"title":"复原完成","items":[{"title":"本阶段目标","content":"六个面分别与各自的中心块同色。","facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"}]} -->

水平转动整个魔方，把一颗顶色`face:U`贴纸没有朝上的角块放在右前上方。从现在起，**始终让同一个面朝前**。

重复 `R' D' R D`，直到右前上角的顶色贴纸朝上。贴纸朝右时做两组，朝前时做四组。每组都要做完最后一个 `D`。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"UUUUUUFUFURRRRRRRRLFRFFFFFFDDDDDDDDDLLULLLLLLBBBBBBBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"UUUUUUFUURRRRRRDBDLFFFFDFFRDDFDDDLFBLLULLLBLLBBBBBBRRD","cameraLatitude":25,"cameraLongitude":35}],"transitions":["(R' D' R D) * 2"],"content":"第一颗：顶色贴纸朝右，连续做两组。"} -->

这时前两层会暂时被打乱，先不用管。**只转动顶层**，把下一颗需要翻正的角块送到右前上方。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"UUUUUUFUURRRRRRDBDLFFFFDFFRDDFDDDLFBLLULLLBLLBBBBBBRRD","cameraLatitude":25,"cameraLongitude":35},{"facelets":"UUUUUUUUFLFFRRRDBDLLUFFDFFRDDFDDDLFBBBBLLLBLLRRRBBBRRD","cameraLatitude":25,"cameraLongitude":35}],"transitions":["U'"],"content":"图中下一颗在左前上方，转 U' 把它移到右前上方。"} -->

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"UUUUUUUUFLFFRRRDBDLLUFFDFFRDDFDDDLFBBBBLLLBLLRRRBBBRRD","cameraLatitude":25,"cameraLongitude":35},{"facelets":"UUUUUUUUUFFFRRRRRRLLLFFFFFFDDDDDDDDDBBBLLLLLLRRRBBBBBB","cameraLatitude":25,"cameraLongitude":35}],"transitions":["(R' D' R D) * 4"],"content":"第二颗：顶色贴纸朝前，连续做四组。"} -->

如果还有顶色贴纸朝向侧面，继续用同样的方法逐颗翻正。等整个顶面同色后，转动顶层，让四个侧面与各自的中心块对齐。

<!-- tutorial-widget:cube-sequence {"cubes":[{"facelets":"UUUUUUUUUFFFRRRRRRLLLFFFFFFDDDDDDDDDBBBLLLLLLRRRBBBBBB","cameraLatitude":25,"cameraLongitude":35},{"facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB","cameraLatitude":25,"cameraLongitude":35}],"transitions":["U"],"content":"图中最后转一次 U，魔方就复原了。"} -->

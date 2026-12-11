# 石墨文档 · 复制为米游社格式

一个只在石墨文档页运行的用户脚本。选中正文后，浮窗会提供「复制」和「复制为米游社格式」。转换版保留米游社能识别的颜色、粗体、小标题、链接和图片顺序。

## 安装和使用

1. 在浏览器中启用 Tampermonkey（篡改猴），从 [最新 Release](https://github.com/HustThulium/copy_for_miyoushe/releases/latest) 下载 `shimo-copy-for-miyoushe.user.js`。如果没有出现安装提示，可以在篡改猴里新建脚本，粘贴文件内容并保存。
2. 刷新石墨文档，选中正文，点击「复制为米游社格式」。
3. 到米游社发帖正文按 `Ctrl+V`。图片由米游社原生粘贴流程处理。

浮窗里的「复制」和普通 `Ctrl+C` 都会保留石墨原格式。

## 兼容性

已在桌面版 Chrome + Tampermonkey 验证。Firefox + Greasemonkey 未验证，可能回退到石墨原格式。

# SeakDeok

SeakDeok 是一个「碳基小模型」驱动的聊天整活页：界面与基础交互来自 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo)，但所有本该由 AI 完成的活儿，全部交给屏幕前的你亲手完成。没有后端，不调用任何模型接口，也不需要 API Key。

线上地址：<https://seakdeok.pages.dev>

## 碳基模型都干了什么

- 提问后弹出任务弹窗，要你先自己回答一遍，再把你的答案原样当作「AI 回答」展示，落款 `模型Human-当天日期-1.5b`。
- 重新生成会再要你写一个新答案，旧答案作为消息版本保留，可以左右切换。
- 语音朗读不走 TTS：点击朗读后由你朗读回答并录音，之后播放的就是你自己的录音。
- 语音输入不走 ASR：录完音后先听一遍自己的录音，再手动把刚才说的话打出来。
- 深度思考的思考过程要你自己写，原样展示在思考区；带附件时要自己看完附件写下关键内容；开智能搜索时要自己搜索并贴来链接或资料。
- 复制、点赞、点踩、重新生成、继续生成（自己接着写）、消息分支、编辑提问、重命名与删除对话、附件上传预览都保留。

## 数据存储

- 对话、消息、附件原件、朗读录音、语音输入录音全部只放在当前页面的内存里，刷新页面即全部消失。
- 不写入 IndexedDB，也不写入 localStorage 的对话数据。
- 设置入口已移除，主题跟随系统，界面语言跟随浏览器。

## 本地开发

需要 Node.js 22.12 及以上与 pnpm。

```sh
pnpm install
pnpm dev
```

打开 http://localhost:8090。构建静态站点：

```sh
pnpm build
```

产物输出到 `dist/`，可直接双击 `dist/index.html` 打开，也可以部署到任意静态托管。

## 部署

仓库已接入 Cloudflare Pages 的 Git 集成，推送到 `main` 分支自动构建并部署到 <https://seakdeok.pages.dev>。构建命令 `pnpm build`，输出目录 `dist`，Node 版本 22.12.0。

## 来源与许可

界面与基础交互基于 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo)（MIT License）修改，原许可证见 [LICENSE](LICENSE)。修改部分包括：品牌更名为 SeakDeok、移除设置入口、用碳基流程替换全部模型与语音接口、会话与录音改为纯内存存储。

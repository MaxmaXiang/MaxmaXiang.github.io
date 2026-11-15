# mxBlog · 个人博客源码

用 [Hexo](https://hexo.io/) + [Butterfly](https://github.com/jerryc127/hexo-theme-butterfly) 搭建的个人博客。

- 线上地址：<https://mxblog.tech/>（GitHub Pages，自定义域名）
- 仓库：<https://github.com/MaxmaXiang/MaxmaXiang.github.io>

---

## 一、两条分支，各管一件事

| 分支 | 存放内容 | 谁来更新 | 能不能手动改 |
| --- | --- | --- | --- |
| `main` | **编译后的站点**：`hexo generate` 生成的 HTML / CSS / JS / `search.xml`，GitHub Pages 直接对外提供 | `hexo deploy` 自动强制推送 | ❌ 不要手动提交或推送 |
| `source`（当前分支） | **源码**：文章 markdown、配置、脚本 | `git push origin source` | ✅ 平时都在这里提交 |

> ⚠️ **绝对不要**把源码推送到 `main`。那会用源码目录覆盖线上站点，Pages 会直接变成文件列表 / 404。
> 这个仓库早期确实做过一次这样的尝试（本地残留的 `main` = `79aeaff "Manual deploy test"`），现在源码已经彻底分离到 `source`。

---

## 二、目录结构

```
mxBlog/
├── _config.yml                  # 站点配置（标题、url、permalink、deploy、搜索数据生成）
├── _config.butterfly.yml        # 主题配置（菜单、头像、banner、搜索开关、inject 注入）★改这里
├── package.json / package-lock.json
├── scaffolds/                   # hexo new 用的模板
├── source/                      # ★文章与站内静态资源
│   ├── _posts/                  #   ← 所有文章（markdown）
│   ├── js/nav-search.js         #   导航栏搜索框脚本
│   ├── css/nav-search.css       #   导航栏搜索框样式
│   ├── categories/  tags/       #   分类页、标签页
│   ├── CNAME                    #   自定义域名 mxblog.tech
│   └── README.md                #   博客首页内容（被 skip_render 跳过）
├── themes/butterfly/            # 主题（独立 git 仓库，不纳入本仓库）
├── public/                      # 生成产物（不入库，deploy 时推送到 main）
└── .deploy_git/                 # hexo-deployer-git 的临时仓库（不入库）
```

---

## 三、换电脑 / 重新克隆后怎么跑起来

```bash
# 1. 拉源码分支
git clone -b source https://github.com/MaxmaXiang/MaxmaXiang.github.io.git mxBlog
cd mxBlog

# 2. 装依赖
npm install

# 3. 装主题（主题是独立仓库，不在本仓库里）
git clone https://github.com/jerryc127/hexo-theme-butterfly.git themes/butterfly
git -C themes/butterfly checkout ca030589fb1c1d99d34c3963c0dff35c8f474b46   # v5.4.0-b1

# 4. 本地预览
npx hexo clean && npx hexo generate && npx hexo server
# 浏览器打开 http://localhost:4000
```

> 注意：`themes/butterfly/_config.yml` 用主题仓库自带的默认值，**不要改**；所有主题定制都在根目录 `_config.butterfly.yml` 里。

---

## 四、写文章

```bash
npx hexo new "文章标题"          # 在 source/_posts/ 生成 md
npx hexo server                 # 边写边预览（改完刷新即可，不用重新 generate）
```

- 文章头部 front-matter 常用字段：`title`、`date`、`categories`、`tags`、`top_img`、`cover`
- 站内图片放 `source/img/`，文章里用 `![](/img/xxx.png)` 引用
- 目前大部分配图用的是外部图床（imgdb）

---

## 五、发布到线上（更新网站）

```bash
npx hexo clean && npx hexo generate && npx hexo deploy
```

`hexo deploy` 做的事：把 `public/` 目录的内容提交到 `.deploy_git`，然后**强制推送**到
`https://github.com/MaxmaXiang/MaxmaXiang.github.io.git` 的 `main` 分支。

推上去之后 GitHub Pages 会自动发布（通常 30 秒 ~ 2 分钟），刷新 <https://mxblog.tech/> 即可。
如果看到的还是旧内容，先 `Ctrl+F5` 强刷（HTML 有 10 分钟缓存）。

---

## 六、备份源码（更新 source 分支）

```bash
git add -A
git commit -m "post: 新增《xxx》"
git push origin source
```

建议节奏：**每次发布后顺手 commit + push 一次**，这样线上内容与源码就对应上了。

---

## 七、配置放在哪（重要）

| 文件 | 作用 | 升级主题会不会丢 |
| --- | --- | --- |
| `_config.yml` | 站点配置：标题、作者、`url`、永久链接、部署地址、搜索数据生成参数 | 不会（站点自己的文件） |
| `_config.butterfly.yml` | **主题全部配置**：菜单、头像、banner、侧边栏、搜索开关、`inject` 注入等 | ✅ 不会，这是重点 |
| `themes/butterfly/_config.yml` | 主题作者提供的默认值，只作参考 | ❌ 会被主题升级覆盖，所以**不要改** |

为什么根目录这个文件叫 `_config.butterfly.yml`？
Hexo 会加载 `_config.<theme 名称>.yml`。本项目 `_config.yml` 里是 `theme: butterfly`，主题目录是 `themes/butterfly`，
所以文件名必须是 `_config.butterfly.yml`（早期主题目录叫 `hexo-theme-butterfly`，那样文件名就得是 `_config.hexo-theme-butterfly.yml`）。

配置优先级：`themes/butterfly/_config.yml`（默认值） < `_config.butterfly.yml`（你的设置）。

---

## 八、搜索是怎么实现的

三层组成：

1. **数据**：`hexo-generator-searchdb` 把文章导出成 `public/search.xml`
   （`_config.yml` 里 `search.format: striptags`，只保留纯文本，85 篇文章约 640KB，gzip 后约 240KB）
2. **导航栏搜索框**（桌面端，输入即搜）：
   - 源代码：`source/js/nav-search.js` + `source/css/nav-search.css`
   - 通过 `_config.butterfly.yml` 里的 `inject.head` / `inject.bottom` 引入，不需要改主题模板
   - 支持：实时下拉结果、关键词高亮、`↑`/`↓` 选择、`Enter` 跳转、`Esc` 关闭、`Ctrl/⌘ + K` 聚焦
   - 宽度 ≤ 768px 时自动隐藏，改用主题自带的搜索图标 + 弹窗
3. **主题弹窗搜索**（移动端 / 图标入口）：`_config.butterfly.yml` 里 `search.local_search.preload: true`，
   页面加载后自动在后台预取数据，点开即可直接搜

调试提示：

- 搜索没反应 → 先确认 `https://mxblog.tech/search.xml` 能打开；再看页面 HTML 里有没有
  `nav-search.js` / `nav-search.css` 的注入标签
- 改了 `nav-search.js` / `nav-search.css` 之后，记得把 `_config.butterfly.yml` 里 `inject` 的
  `?v=20261115` 版本号改一下（浏览器会缓存 10 分钟）
- 想调结果条数 / 摘要长度 → 改 `nav-search.js` 顶部的 `MAX_ITEMS`、`SNIPPET_LEN`

---

## 九、升级主题

```bash
git -C themes/butterfly fetch --all
git -C themes/butterfly checkout <新版本 commit 或 tag>
npx hexo clean && npx hexo generate && npx hexo server   # 本地先看效果
```

因为所有定制都在 `_config.butterfly.yml`，升级不会丢配置。
如果新版本主题增加了新配置项，主题自带的 `_config.yml` 里会有默认值，需要时再抄到 `_config.butterfly.yml`。

---

## 十、常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| `git push` 报 non-fast-forward | 说明你在往 `main` 推源码。**别推**，源码用 `git push origin source` |
| 想删掉历史遗留的本地 main | `git branch -D main`（远端 main 是站点，不受影响） |
| 部署报错 / 要密码 | Git 凭据过期，重新 `git credential-manager github login` |
| 网页更新了但样式没变 | 强刷 `Ctrl+F5`；或检查 `inject` 里的 `?v=` 是否更新 |
| `hexo generate` 报找不到主题 | `themes/butterfly` 不存在，按第三节重新 clone |
| 本地 `hexo server` 改了文件不生效 | `Ctrl+C` 后重新 `hexo clean && hexo server` |

---

## 十一、版本

| 组件 | 版本 |
| --- | --- |
| Hexo | 7.3.0 |
| Butterfly | 5.4.0-b1（commit `ca03058`） |
| Node.js | v24.19.0（建议 18+） |
| 插件 | `hexo-deployer-git`、`hexo-generator-searchdb`、`hexo-wordcount`、`hexo-renderer-pug` / `stylus` / `kramed` 等，见 `package.json` |

# 材质书房 · CMF Library

一座新能源汽车色彩、材料与工艺设计师的静态博客图书馆。每篇 Markdown 文章生成一本可翻阅的书，子文件夹构成馆藏分类。首页、文章、样片和脚本一起发布到静态空间。

## 一键构建网站

安装带 npm 的 Node.js 20 或更高版本，建议使用 Node.js 24。Mac 用户可以在访达中双击根目录的 [build.command](build.command)，也可以在仓库根目录运行以下命令。

```sh
./build.command
```

脚本会按需安装依赖，读取 `cmf-library/content/` 下的文章和图片，生成并检查 `cmf-library/dist/`。首次安装依赖需要联网。以后改完文章再运行同一个脚本即可。请勿直接修改 `dist/`，重新构建会替换该目录。脚本不会提交、推送或部署。

## 本地阅读与写作

项目目录为 `cmf-library/`。以下命令从仓库根目录运行，建议使用 Node.js 24。

```sh
npm ci --prefix cmf-library
npm --prefix cmf-library run dev
```

在终端显示的本地地址打开书房。将新文章写入 `cmf-library/content/分类/书名.md`，子分类可继续嵌套。修改 Markdown 后，开发服务器会重新生成书架与阅读页。示例封面放在 `cmf-library/public/images/`。详细的文章字段、分页与配图示例见[写作手册](cmf-library/README.md)。

构建完成后，可以直接用任意静态服务器打开成品目录。下面的命令使用 Python 启动本地预览。

```sh
python3 -m http.server 8000 --directory cmf-library/dist
```

浏览器访问 [本地图书馆](http://localhost:8000/)。

## GitHub Pages

推送到 `main` 后，[GitHub Actions 工作流](.github/workflows/pages.yml) 会使用 Node.js 24 运行 `build.command`，按锁文件安装依赖、生成网站，再[检查各页面的站内链接和资源路径](.github/scripts/check-pages.py)。检查通过后，只有 `cmf-library/dist/` 内的网站文件会发布到 GitHub Pages。构建或检查失败时，线上版本保持不变。

### 首次启用

在[仓库的 Pages 设置](https://github.com/shaynenhoo/shaynehoo-web/settings/pages)中找到 **Build and deployment**，将 **Source** 设为 **GitHub Actions**。工作流使用 GitHub 自动提供的令牌，无需配置个人令牌。

首次提交要包含工作流、检查脚本、构建脚本和完整网站源码。在仓库根目录执行以下命令，提交前检查暂存清单。

```sh
git add .github/workflows/pages.yml .github/scripts/check-pages.py build.command README.md \
  cmf-library/package.json cmf-library/package-lock.json \
  cmf-library/scripts cmf-library/public cmf-library/content
git diff --cached --stat
git commit -m "配置 GitHub Pages 自动构建和发布"
git push origin main
```

### 日常更新

以后只需提交改动的源码、文章和图片并推送到 `main`。无需本地执行构建或提交 `dist/`。在 [Actions 运行记录](https://github.com/shaynenhoo/shaynehoo-web/actions/workflows/pages.yml) 中可查看日志和成功部署后的网站地址。如果推送后才启用 Pages，在该页面选择 **Run workflow → main** 即可重新发布。手动选择其他分支只会构建和检查。

平台说明见 [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## Vercel

登录 Vercel，选择 **Add New → Project**，导入这个 Git 仓库。**Root Directory** 设为仓库根目录 `.`，生产分支选择 `main`。[vercel.json](vercel.json) 已配置依赖安装、构建命令和发布目录 `cmf-library/dist`。点击 **Deploy** 后，后续推送会由 Git 集成触发部署。

也可以在仓库根目录通过 CLI 连接自己的账号和项目。

```sh
npx vercel login
npx vercel link
npx vercel deploy --prod
```

在 `link` 提示中选定团队和项目，源代码目录保留 `./`。平台说明见 [Vercel 项目配置](https://vercel.com/docs/project-configuration/vercel-json)。

## Cloudflare Pages

选择 **Git 集成** 时，在 Cloudflare 的 **Workers & Pages** 中新建 **Pages** 项目并连接仓库，生产分支选 `main`。根目录保留默认的仓库根，框架选择 **None**。构建命令填 `npm ci --prefix cmf-library && npm --prefix cmf-library run build`，输出目录填 `cmf-library/dist`，构建环境变量 `NODE_VERSION` 可设为 `24`。项目名与 [wrangler.toml](wrangler.toml) 的 `name` 保持一致。平台说明见 [Cloudflare Pages 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/)。

选择 **直接上传** 时，可使用已生成的 `cmf-library/dist/`。先在仓库根目录登录自己的 Cloudflare 账号并创建 Pages 项目。已有同名项目可跳过创建。

```sh
npx wrangler@4 login
npx wrangler@4 pages project create shaynehoo-web --production-branch main
npx wrangler@4 pages deploy --branch main
```

Wrangler 从 [wrangler.toml](wrangler.toml) 读取项目名和输出目录。如需自定义项目名，同步修改配置中的 `name` 与首次创建命令。部署结束后 CLI 会显示可访问的地址。通过控制台直接上传时，选择 **Pages → Direct Upload** 并上传 `dist` 文件夹即可。Cloudflare 在项目创建时确定 Git 集成或直接上传的方式。[Cloudflare Pages 直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)

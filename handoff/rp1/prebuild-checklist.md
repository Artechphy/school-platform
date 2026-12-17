# 校聚 RP/1 编译与 Windows 验收清单

输入 `build-a4dbc1e5d323` · `dbad6540ea87c82c` · dist `94765f78a8347e96eeeb64a05af1a0e50b44279830befa7dc71debe836f6b532`
采集来源 `chrome-dist` · 切片 `ALL` · 全量声明分母 72。

| 包 | 页 | 采集态 | 已接线 | 可观察 | 带事件控件 |
| --- | ---: | ---: | ---: | ---: | ---: |
| s0-probe.rp1.json | 4 | 8 | 9/72 | 9/72 | 72 |
| xiaoju-mobile.rp1.json | 17 | 41 | 53/72 | 53/72 | 466 |
| xiaoju-admin.rp1.json | 8 | 13 | 15/72 | 15/72 | 155 |
| xiaoju-all.rp1.json | 25 | 54 | 68/72 | 68/72 | 628 |

- s0-probe.rp1.json 未计入可观察分子：m-home-open-search、m-detail-share、m-detail-chat、m-detail-album、spec-tok-copy
- xiaoju-mobile.rp1.json 未计入可观察分子：m-detail-share、m-rev-org-reply
- xiaoju-admin.rp1.json 未计入可观察分子：adm-dash-charts、spec-tok-copy
- xiaoju-all.rp1.json 未计入可观察分子：m-detail-share、m-rev-org-reply、adm-dash-charts、spec-tok-copy

带事件控件含 click/change 等事件。可观察分子由实际事件与可达状态计算，包含可见内容更新、有效跨页跳转、状态切换、显隐和被其他页或分支消费的变量。票券「进行中」为额外原型态，单独于 54 个基准采集态。

## 样式

- 保留组件坐标、颜色、原生表单、字号字重、可映射边线方向、圆角和 PNG 图像。文本优先扩宽或换行。
- 复杂 CSS 渐变取首色实底，投影与混合模式省略，多边颜色/粗细统一为首个有效边样式。底部导航置于长画布末尾，详情主 CTA 保留首屏。
- 截图对比和 RP/1 静态检查是前置证据。实际字体、点击、交互及打开保存由 Windows 验收。

## Windows 原生验收

- [ ] 用 Windows Axure RP 9 新建单页空白工程，将页面命名为 Page 1 并保存模板。
- [ ] 生成并打开 S0，验证中文排版、七个分类、首屏 CTA、身份守卫和审核抽屉关闭。
- [ ] 浏览器预览 S0，原地保存、关闭并重新打开。通过后生成全量包。
- [ ] 验证公告发布/下线、封禁/解封、认证审核、活动取消退款、支付取消与成功去向、重复核销、私信和信用档案同步。

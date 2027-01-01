# Prompt Optimizer - Privacy Policy

*Last Updated: December 31, 2026*

## Introduction

Thank you for using the "Prompt Optimizer" Chrome extension (hereinafter referred to as "this extension"). This privacy policy explains how we collect, use, store, and protect your information. We highly value your privacy and are committed to protecting your personal data.

**Important Note: This extension is a pure client-side application with no backend server. All data storage and management is performed locally in your browser. However, please note that the prompt optimization feature requires calling third-party AI service provider APIs.**

## Information We Collect

### Information We Do NOT Collect

This extension does not collect, store, or transmit the following information:
- Your personal identification information
- Your browsing history
- Content of websites you visit
- Your location data
- Your device information
- Your prompt content or usage habits

As a pure client-side application, we do not operate any servers to collect or store your information.

### Information Stored Locally

This extension only stores the following information on your local device:
- API keys you provide (stored locally in your browser's extension storage)
- Your extension settings and preferences (including whether clicking the toolbar icon opens the Side Panel or a full tab)
- Prompt optimization history and favorite prompts you save locally
- Temporary right-click selection text passed via Chrome's in-memory `chrome.storage.session` when you explicitly choose a context menu action (immediately cleared once consumed and never written to disk or uploaded)

This information is stored entirely on your local device and is not transmitted to any of our servers. All data operations are processed within your browser, and we cannot access this information.

The extension does not inject content scripts into webpages, does not read your browsing history, and only receives text that you explicitly select and send via the context menu.

## Data Transmission

When you use this extension to optimize prompts, your prompt content is sent directly from your browser to the API of the AI service provider you have configured (such as OpenAI, Google Gemini, or DeepSeek). These transmissions:

1. Are authenticated using the API key you provide
2. Are transmitted over HTTPS encrypted connections
3. Are subject to the privacy policies and terms of the respective API service providers
4. Do not pass through our servers or any intermediate servers
5. Are initiated and processed entirely within your browser

**Important Notes:**
- We have no servers to intercept, store, or process your API requests
- All API requests are sent directly from your browser to the respective AI service provider, and responses are returned directly to your browser
- Although this extension is a pure client-side application, the prompt optimization feature does require sending your prompt content to third-party AI service providers (such as OpenAI, Google, etc.)
- These third-party service providers will process your data according to their respective privacy policies

## Third-Party Services

This extension may use the following third-party services:
- **OpenAI API**: When you choose to use OpenAI models
- **Google Gemini API**: When you choose to use Gemini models
- **DeepSeek API**: When you choose to use DeepSeek models
- **Other Custom APIs**: When you configure custom API endpoints

Please note that these third-party services have their own privacy policies and data handling practices. We recommend reviewing the privacy policies of these services to understand how they handle your data. Since this extension is a pure client-side application, your browser communicates directly with these services without going through any intermediate servers.

## Data Security

We take the following measures to protect your data:
- Pure client-side architecture with no proprietary servers collecting data
- All API keys are encrypted using browser secure storage mechanisms
- All data transmissions are made directly over HTTPS encrypted connections
- No personal data is stored on any external servers
- All data management and storage is performed in your local browser

## Clear Statement on Data Processing

To avoid any misunderstanding, we hereby clearly explain the data processing flow:

1. **Local Data Storage and Management**: All settings, configurations, and history are stored in your local browser
2. **Prompt Optimization Process**:
   - When you request prompt optimization, your prompt content is sent directly from your browser to the AI service provider you selected (such as OpenAI)
   - These AI service providers process your prompt and return optimization results
   - The entire process does not go through our servers
   - Your prompt content and optimization results are subject to the privacy policies of the respective AI service providers

## Children's Privacy

This extension is not intended for children under 13 years of age, and we do not knowingly collect personal information from children under 13. As a pure client-side application, this extension does not collect personal information from any users.

## Policy Changes

We may update this privacy policy from time to time. When we make significant changes, we will notify you through extension updates and post the updated privacy policy on this page.

## Contact Us

If you have any questions or suggestions about this privacy policy, please contact us through:
- GitHub Issues: https://github.com/linshenkx/prompt-optimizer/issues

## Consent

By installing and using this extension, you confirm that you have read and agree to the terms of this privacy policy. You also confirm that you understand this extension is a pure client-side application that operates without proprietary server involvement, all data storage and management is performed in your local browser, but the prompt optimization feature requires sending your prompt content to third-party AI service providers.

---

# 提示词优化器 - 隐私政策

*最后更新日期：2026年12月31日*

## 引言

感谢您使用"提示词优化器"Chrome扩展（以下简称"本扩展"）。本隐私政策旨在向您说明我们如何收集、使用、存储和保护您的信息。我们高度重视您的隐私，并致力于保护您的个人数据安全。

**特别说明：本扩展是一个纯客户端应用程序，没有后端服务器，所有数据存储和管理均在您的本地浏览器中完成。但请注意，提示词优化功能需要调用第三方AI服务提供商的API。**

## 我们收集的信息

### 我们不收集的信息

本扩展不会收集、存储或传输以下信息：
- 您的个人身份信息
- 您的浏览历史
- 您访问的网站内容
- 您的位置数据
- 您的设备信息
- 您的提示词内容或使用习惯

作为纯客户端应用，我们不运营任何服务器来收集或存储您的信息。

### 本地存储的信息

本扩展仅在您的本地设备上存储以下信息：
- 您自行提供的 API 密钥（仅保存在本机浏览器扩展存储中）
- 您的扩展设置和偏好（包括点击扩展图标默认打开侧边栏还是完整标签页）
- 您保存在本地的提示词优化历史记录与收藏夹内容
- 您主动点击右键菜单时，通过浏览器会话内存（`chrome.storage.session`）临时传递给扩展界面的选中文本（消费后立即清除，不落盘、不上传）

这些信息完全存储在您的本地设备上，不会被传输到任何我们的服务器。所有数据操作都在您的浏览器内部处理，我们无法访问这些信息。

本扩展不向第三方网页注入脚本，不读取您的浏览历史，仅在您主动点击右键菜单时接收当前选中的纯文本。

## 数据传输

当您使用本扩展优化提示词时，您的提示词内容将直接从您的浏览器发送到您配置的AI服务提供商（如OpenAI、Google Gemini或DeepSeek）的API。这些传输：

1. 使用您自己提供的API密钥进行身份验证
2. 通过HTTPS加密连接传输
3. 受相应API服务提供商的隐私政策和条款约束
4. 不经过我们的服务器或任何中间服务器
5. 完全在您的浏览器中发起和处理

**重要说明：**
- 我们没有服务器来拦截、存储或处理您的API请求
- 所有API请求直接从您的浏览器发送到相应的AI服务提供商，并且响应直接返回到您的浏览器
- 虽然本扩展是纯客户端应用，但优化提示词的功能确实需要将您的提示词内容发送到第三方AI服务提供商（如OpenAI、Google等）
- 这些第三方服务提供商将根据其各自的隐私政策处理您的数据

## 第三方服务

本扩展可能使用以下第三方服务：
- **OpenAI API**：当您选择使用OpenAI模型时
- **Google Gemini API**：当您选择使用Gemini模型时
- **DeepSeek API**：当您选择使用DeepSeek模型时
- **其他自定义API**：当您配置自定义API终端点时

请注意，这些第三方服务有自己的隐私政策和数据处理实践。我们建议您查阅这些服务的隐私政策，了解他们如何处理您的数据。由于本扩展是纯客户端应用，您的浏览器将直接与这些服务通信，不经过任何中间服务器。

## 数据安全

我们采取以下措施保护您的数据：
- 纯客户端架构，没有自有服务器收集数据
- 所有API密钥都使用浏览器的安全存储机制进行加密存储
- 所有数据传输都通过HTTPS加密连接直接进行
- 不在任何外部服务器上存储您的个人数据
- 所有数据管理和存储在您的本地浏览器中完成

## 数据处理的明确说明

为了避免任何误解，我们特此明确说明数据处理流程：

1. **本地数据存储和管理**：所有设置、配置和历史记录都存储在您的本地浏览器中
2. **提示词优化过程**：
   - 当您请求优化提示词时，您的提示词内容将从您的浏览器直接发送到您选择的AI服务提供商（如OpenAI）
   - 这些AI服务提供商会处理您的提示词并返回优化结果
   - 整个过程不经过我们的服务器
   - 您的提示词内容和优化结果会受到相应AI服务提供商隐私政策的约束

## 儿童隐私

本扩展不针对13岁以下的儿童，我们也不会故意收集13岁以下儿童的个人信息。作为纯客户端应用，本扩展不会收集任何用户的个人信息。

## 政策变更

我们可能会不时更新本隐私政策。当我们进行重大变更时，我们将通过扩展更新通知您，并在本页面上发布更新后的隐私政策。

## 联系我们

如果您对本隐私政策有任何疑问或建议，请通过以下方式联系我们：
- 通过GitHub Issues: https://github.com/linshenkx/prompt-optimizer/issues

## 同意

通过安装和使用本扩展，您确认您已阅读并同意本隐私政策的条款。您也确认理解本扩展是纯客户端应用程序，在没有自有服务器参与的情况下运行，所有数据存储和管理都在您的本地浏览器中进行，但优化提示词的功能需要将您的提示词内容发送到第三方AI服务提供商。 
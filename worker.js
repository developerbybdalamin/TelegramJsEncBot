// Cloudflare Worker Telegram Bot with Webhook
// HTML Protect Bot - Mobile Friendly Version

// Environment Variables needed in Cloudflare:
// BOT_TOKEN: Your Telegram Bot Token
// SECRET_PATH: Webhook secret path (random string)
// BASE_URL: Your worker URL (e.g., https://your-bot.workers.dev)

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    
    // Webhook verification
    if (url.pathname === `/${env.SECRET_PATH}` && request.method === 'POST') {
      return await handleTelegramUpdate(request, env);
    }
    
    // Set webhook (run once)
    if (url.pathname === '/set-webhook' && request.method === 'GET') {
      return await setWebhook(env);
    }
    
    // Remove webhook
    if (url.pathname === '/remove-webhook' && request.method === 'GET') {
      return await removeWebhook(env);
    }
    
    // Home page
    return new Response(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>HTML Protect Bot</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; }
          .container { background: #f5f5f5; padding: 20px; border-radius: 10px; }
          h1 { color: #333; }
          .status { background: #4CAF50; color: white; padding: 10px; border-radius: 5px; }
          .btn { display: inline-block; padding: 10px 20px; background: #0088cc; color: white; 
                 text-decoration: none; border-radius: 5px; margin: 5px; }
          .mobile-info { background: #e3f2fd; padding: 15px; border-radius: 5px; margin: 15px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🤖 HTML Protect Bot</h1>
          <div class="mobile-info">
            <h3>📱 Mobile Compatible</h3>
            <p>This bot works perfectly on mobile devices!</p>
          </div>
          <p>Bot is running on Cloudflare Worker</p>
          <div class="status">✅ Bot Status: Active</div>
          <br>
          <a href="https://t.me/${(await getBotInfo(env)).username}" class="btn" target="_blank">
            Open in Telegram
          </a>
          <a href="/set-webhook" class="btn">Set Webhook</a>
          <a href="/remove-webhook" class="btn">Remove Webhook</a>
        </div>
      </body>
      </html>
    `, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
};

// ================= TELEGRAM BOT HANDLERS =================
async function handleTelegramUpdate(request, env) {
  try {
    const update = await request.json();
    
    // Initialize bot
    const botToken = env.BOT_TOKEN;
    const baseUrl = env.BASE_URL || `https://${new URL(request.url).hostname}`;
    
    // User states stored in memory (Cloudflare Worker memory is ephemeral)
    // For production, use KV storage
    let userStates = {};
    
    // Handle different update types
    if (update.message) {
      await handleMessage(update.message, botToken, baseUrl, userStates);
    } else if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, botToken, baseUrl, userStates);
    }
    
    return new Response('OK', { status: 200 });
  } catch (error) {
    console.error('Error handling update:', error);
    return new Response('Error', { status: 500 });
  }
}

// ================= MESSAGE HANDLER =================
async function handleMessage(message, botToken, baseUrl, userStates) {
  const chatId = message.chat.id;
  
  // Handle /start command
  if (message.text === '/start') {
    await sendMessage(botToken, chatId, 
      `🏠 *Welcome to HTML Protect Bot*\\n\\n` +
      `I can protect your HTML files with strong encryption\\n` +
      `Works perfectly on mobile devices 📱\\n\\n` +
      `*How to use:*\\n` +
      `1. Click "Protect HTML" button\\n` +
      `2. Send your HTML file\\n` +
      `3. Get protected file instantly\\n\\n` +
      `Credit: @BDALAMINHACKER`,
      [
        [{ text: "🔐 Protect HTML", callback_data: "protect" }],
        [{ text: "📱 Open Web Version", url: baseUrl }]
      ]
    );
  }
  
  // Handle document (HTML file)
  if (message.document && userStates[chatId] === 'awaiting_html') {
    await processHTMLFile(message, botToken, chatId);
    delete userStates[chatId];
  }
}

// ================= CALLBACK QUERY HANDLER =================
async function handleCallbackQuery(callbackQuery, botToken, baseUrl, userStates) {
  const chatId = callbackQuery.message.chat.id;
  const messageId = callbackQuery.message.message_id;
  const data = callbackQuery.data;
  
  // Answer callback query
  await answerCallbackQuery(botToken, callbackQuery.id);
  
  if (data === 'protect') {
    userStates[chatId] = 'awaiting_html';
    await editMessage(botToken, chatId, messageId,
      "📄 *Send your HTML file*\\n\\n" +
      "Please upload your HTML file now\\n" +
      "File should have \\.html extension\\n\\n" +
      "Credit: @BDALAMINHACKER",
      [[{ text: "🏠 Home", callback_data: "home" }]]
    );
  } else if (data === 'home') {
    delete userStates[chatId];
    await editMessage(botToken, chatId, messageId,
      "🏠 *Home*\\n\\n" +
      "One-click HTML Protection\\n" +
      "Works on mobile 📱\\n\\n" +
      "Credit: @BDALAMINHACKER",
      [[{ text: "🔐 Protect HTML", callback_data: "protect" }]]
    );
  }
}

// ================= HTML PROCESSING =================
async function processHTMLFile(message, botToken, chatId) {
  const fileId = message.document.file_id;
  const fileName = message.document.file_name || 'document.html';
  
  // Send processing message
  const processingMsg = await sendMessage(botToken, chatId, "⏳ *Processing your file...*\\nPlease wait");
  
  try {
    // Get file from Telegram
    const fileUrl = `https://api.telegram.org/file/bot${botToken}/${await getFilePath(botToken, fileId)}`;
    
    // Download file
    const response = await fetch(fileUrl);
    const htmlContent = await response.text();
    
    // Protect HTML
    const protectedHTML = protectHTML(htmlContent);
    
    // Generate unique filename
    const protectedFileName = `Protected_${Date.now()}.html`;
    
    // Send protected file
    await sendDocument(botToken, chatId, protectedHTML, protectedFileName,
      "✅ *HTML Protected* \\(Max Security\\)\\n\\n" +
      "File successfully encrypted\\n" +
      "Credit: @BDALAMINHACKER"
    );
    
    // Delete processing message
    await deleteMessage(botToken, chatId, processingMsg.result.message_id);
    
  } catch (error) {
    await editMessage(botToken, chatId, processingMsg.result.message_id,
      "❌ *Error processing file*\\n\\n" +
      "Please make sure you sent a valid HTML file"
    );
    console.error('Error:', error);
  }
}

// ================= HTML PROTECTION FUNCTION =================
function protectHTML(html) {
  // Step 1: URL encode
  const encoded = encodeURIComponent(html);
  
  // Step 2: Base64
  const b64 = btoa(encoded);
  
  // Step 3: Hex encoding
  let hex = '';
  for (let i = 0; i < b64.length; i++) {
    hex += b64.charCodeAt(i).toString(16).padStart(2, '0');
  }
  
  // Step 4: Add junk data
  let withJunk = '';
  for (let i = 0; i < hex.length; i += 2) {
    withJunk += hex.substr(i, 2);
    if (Math.random() > 0.7) {
      withJunk += 'ghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
    }
  }
  
  // Step 5: Split into chunks
  const chunkSize = 2000;
  const chunks = [];
  for (let i = 0; i < withJunk.length; i += chunkSize) {
    chunks.push(withJunk.substr(i, chunkSize));
  }
  
  // Create JavaScript variables
  let jsVars = '';
  const varNames = [];
  chunks.forEach((chunk, i) => {
    const varName = `_d${i}`;
    jsVars += `    var ${varName}="${chunk}";\n`;
    varNames.push(varName);
  });
  
  const rawAssembly = varNames.join('+');
  
  // Return complete protected HTML
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Protected HTML</title>
    <style>
        body { margin: 0; padding: 0; background: #000; }
        #loader { position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
                 background: #000; display: flex; flex-direction: column; 
                 align-items: center; justify-content: center; color: #0f0; 
                 font-family: monospace; z-index: 9999; }
        .spinner { width: 50px; height: 50px; border: 5px solid #333; 
                  border-top: 5px solid #0f0; border-radius: 50%; 
                  animation: spin 1s linear infinite; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    </style>
</head>
<body>
    <div id="loader">
        <div class="spinner"></div>
        <div style="margin-top: 20px;">SECURE LOADING...</div>
    </div>

    <script>
(function() {
    // Anti-bot detection
    var isBot = false;
    if (navigator.webdriver || !navigator.languages || navigator.languages.length === 0) {
        isBot = true;
    }
    
    if (isBot) {
        document.body.innerHTML = '<div style="color:red;padding:20px;text-align:center">' +
                                 '<h1>ACCESS DENIED</h1><p>Security violation detected</p></div>';
        return;
    }
    
${jsVars}
    var _raw = ${rawAssembly};
    
    setTimeout(function() {
        try {
            document.getElementById("loader").innerHTML = "DECRYPTING...";
            
            // Remove junk
            var cleanHex = _raw.replace(/[^0-9a-fA-F]/g, "");
            
            // Hex to string
            var base64 = "";
            for (var i = 0; i < cleanHex.length; i += 2) {
                base64 += String.fromCharCode(parseInt(cleanHex.substr(i, 2), 16));
            }
            
            // Decode
            var originalHTML = decodeURIComponent(atob(base64));
            
            // Replace entire document
            document.open();
            document.write(originalHTML);
            document.close();
            
        } catch(e) {
            document.body.innerHTML = '<h3 style="color:red">Decryption Error</h3>';
        }
    }, 1500);
})();
    </script>
</body>
</html>`;
}

// ================= TELEGRAM API HELPERS =================
async function sendMessage(botToken, chatId, text, inlineKeyboard = null) {
  const payload = {
    chat_id: chatId,
    text: text,
    parse_mode: 'MarkdownV2'
  };
  
  if (inlineKeyboard) {
    payload.reply_markup = { inline_keyboard: inlineKeyboard };
  }
  
  return await callTelegramAPI(botToken, 'sendMessage', payload);
}

async function editMessage(botToken, chatId, messageId, text, inlineKeyboard = null) {
  const payload = {
    chat_id: chatId,
    message_id: messageId,
    text: text,
    parse_mode: 'MarkdownV2'
  };
  
  if (inlineKeyboard) {
    payload.reply_markup = { inline_keyboard: inlineKeyboard };
  }
  
  return await callTelegramAPI(botToken, 'editMessageText', payload);
}

async function sendDocument(botToken, chatId, fileContent, fileName, caption) {
  // Create FormData for file upload
  const formData = new FormData();
  formData.append('chat_id', chatId);
  formData.append('caption', caption);
  formData.append('parse_mode', 'MarkdownV2');
  
  // Create file blob
  const blob = new Blob([fileContent], { type: 'text/html' });
  formData.append('document', blob, fileName);
  
  return await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
    method: 'POST',
    body: formData
  }).then(r => r.json());
}

async function deleteMessage(botToken, chatId, messageId) {
  return await callTelegramAPI(botToken, 'deleteMessage', {
    chat_id: chatId,
    message_id: messageId
  });
}

async function answerCallbackQuery(botToken, callbackQueryId) {
  return await callTelegramAPI(botToken, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId
  });
}

async function getFilePath(botToken, fileId) {
  const response = await callTelegramAPI(botToken, 'getFile', { file_id: fileId });
  return response.result.file_path;
}

async function callTelegramAPI(botToken, method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await response.json();
}

// ================= WEBHOOK MANAGEMENT =================
async function setWebhook(env) {
  const webhookUrl = `${env.BASE_URL}/${env.SECRET_PATH}`;
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: env.SECRET_PATH,
      allowed_updates: ['message', 'callback_query']
    })
  });
  
  const result = await response.json();
  
  return new Response(JSON.stringify(result, null, 2), {
    headers: { 'Content-Type': 'application/json' }
  });
}

async function removeWebhook(env) {
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/deleteWebhook`, {
    method: 'POST'
  });
  
  const result = await response.json();
  
  return new Response(JSON.stringify(result, null, 2), {
    headers: { 'Content-Type': 'application/json' }
  });
}

async function getBotInfo(env) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/getMe`);
    return await response.json();
  } catch {
    return { username: 'your_bot' };
  }
}

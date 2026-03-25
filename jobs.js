const https = require('https');

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function httpsPost(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

exports.handler = async function(event) {
  const params = event.queryStringParameters || {};
  const { action, area, keywords, radius, name, type, jobTitle, salary, description } = params;

  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (action === 'search') {
    const appId = '3a811bc7';
    const apiKey = 'd9edfe8b18f8430f240eb605f31e71d3';
    const what = encodeURIComponent(keywords || 'nursery');
    const where = encodeURIComponent(area || 'West Midlands');
    const dist = radius || '10';
    const url = `https://api.adzuna.com/v1/api/jobs/gb/search/1?app_id=${appId}&app_key=${apiKey}&results_per_page=10&what=${what}&where=${where}&distance=${dist}&category=education-jobs`;
    try {
      const raw = await httpsGet(url);
      const data = JSON.parse(raw);
      return { statusCode: 200, headers, body: JSON.stringify(data) };
    } catch(e) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
    }
  }

  if (action === 'brief') {
    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    if (!anthropicKey) return { statusCode: 500, headers, body: JSON.stringify({ error: 'No API key' }) };

    const prompt = `You are Call.io, an AI assistant for UK education recruiters doing cold calls.
Generate a pre-call intelligence briefing for: "${name}" in ${area}.
Setting type: ${type || 'nursery'}. Hiring for: ${jobTitle || 'education roles'}.
${salary && salary !== 'Not specified' ? 'Salary: ' + salary : ''}
${description ? 'Job info: ' + description.slice(0, 200) : ''}
Return ONLY valid JSON, no markdown:
{"googleRating":"4.x/5 or Not found","ofstedRating":"Outstanding/Good/Requires Improvement/Inadequate/Not yet inspected","ofstedYear":"year or Unknown","leadScore":75,"contact":"name and title or Not listed","phone":"number or Search website","hiringFor":"${jobTitle || 'Education roles'}","capacity":"registered vs current","estSince":"year or Unknown","about":"2-3 sentences useful for a recruiter cold calling about staffing","talkingPoints":["point 1","point 2","point 3","point 4"]}`;

    const bodyStr = JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      messages: [{ role: 'user', content: prompt }]
    });

    const options = {
      hostname: 'api.anthropic.com',
      path: '/v1/messages',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
        'Content-Length': Buffer.byteLength(bodyStr)
      }
    };

    try {
      const raw = await httpsPost(options, bodyStr);
      const data = JSON.parse(raw);
      const text = data.content?.map(i => i.text || '').join('') || '';
      const clean = text.replace(/```json|```/g, '').trim();
      const brief = JSON.parse(clean);
      return { statusCode: 200, headers, body: JSON.stringify(brief) };
    } catch(e) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
    }
  }

  return { statusCode: 400, headers, body: JSON.stringify({ error: 'Unknown action' }) };
};

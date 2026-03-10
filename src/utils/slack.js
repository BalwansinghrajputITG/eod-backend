const https = require('https');
const url = require('url');

const sendSlackNotification = async (user, report) => {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) return;

  const dateStr = new Date(report.date).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const payload = {
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `EOD Report: ${user.name}`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Date:* ${dateStr}`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Tasks Completed:*\n${report.tasksCompleted}`,
        },
      },
      ...(report.tasksInProgress
        ? [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*In Progress:*\n${report.tasksInProgress}`,
              },
            },
          ]
        : []),
      ...(report.blockers
        ? [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Blockers:*\n${report.blockers}`,
              },
            },
          ]
        : []),
      {
        type: 'divider',
      },
    ],
  };

  try {
    const parsed = new url.URL(webhookUrl);
    const data = JSON.stringify(payload);

    const options = {
      hostname: parsed.hostname,
      path: parsed.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    };

    await new Promise((resolve, reject) => {
      const req = https.request(options, (res) => {
        res.on('data', () => {});
        res.on('end', resolve);
      });
      req.on('error', reject);
      req.write(data);
      req.end();
    });

    console.log('Slack notification sent');
  } catch (error) {
    console.error('Slack notification failed:', error.message);
  }
};

module.exports = { sendSlackNotification };

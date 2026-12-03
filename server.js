
const express = require("express");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "20kb" }));
app.use(express.static(__dirname));

const apiKey = process.env.GROQ_API_KEY;

app.post("/api/chat", async (req, res) => {
    try {
        const message = req.body.message;

        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                reply: "Please enter a message."
            });
        }

        if (message.length > 4000) {
            return res.status(400).json({
                reply: "Your message is too long. Please shorten it."
            });
        }

        if (!apiKey) {
            return res.status(500).json({
                reply: "Groq API is not configured. Please check the server setup."
            });
        }

        const startTime = Date.now();
        let reply;

        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const response = await fetch(
                    "https://api.groq.com/openai/v1/chat/completions",
                    {
                        method: "POST",
                        headers: {
                            "Authorization": `Bearer ${apiKey}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            model: "openai/gpt-oss-20b",
                            messages: [
                                {
                                    role: "user",
                                    content: message
                                }
                            ],
                            max_completion_tokens: 256
                        }),
                        signal: AbortSignal.timeout(60000)
                    }
                );

                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    const error = new Error(
                        data.error?.message || `Groq API error: ${response.status}`
                    );
                    error.status = response.status;
                    throw error;
                }

                reply = data.choices?.[0]?.message?.content;

                if (!reply) {
                    throw new Error("Groq returned an empty response.");
                }

                break;

            } catch (error) {
                const temporaryError =
                    [408, 429, 500, 502, 503, 504].includes(error.status) ||
                    /fetch failed|timeout|aborted|ECONNRESET|ETIMEDOUT/i.test(error.message || "");

                if (!temporaryError || attempt === 3) {
                    throw error;
                }

                console.log(`Retry attempt ${attempt}...`);

                await new Promise(resolve =>
                    setTimeout(resolve, 1500 * attempt)
                );
            }
        }

        console.log(
            "Groq response time:",
            (Date.now() - startTime) / 1000,
            "seconds"
        );

        res.json({
            reply: reply || "I couldn't generate a response. Please try again."
        });

    } catch (error) {
        console.error("Groq request failed:", error.message);

        res.status(500).json({
            reply: "Sorry, the AI request failed. Please check the server terminal and API settings."
        });
    }
});

app.listen(PORT, () => {
    console.log(`NOVA AI is running at http://localhost:${PORT}`);
});

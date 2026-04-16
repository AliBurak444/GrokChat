export default async function handler(req, res) {
    // Only allow POST requests
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Sadece POST istekleri kabul edilir.' });
    }

    // Vercel Environment Variables'tan API Key'i alıyoruz
    const GROK_API_KEY = process.env.GROK_API_KEY;

    if (!GROK_API_KEY) {
        return res.status(500).json({ 
            error: { message: "Vercel üzerinde GROK_API_KEY çevre değişkeni (Environment Variable) bulunamadı." }
        });
    }

    try {
        // xAI API'sine backend üzerinden (güvenli bir şekilde) istek atıyoruz
        const response = await fetch('https://api.x.ai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROK_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(req.body) // Frontend'den gelen mesajları aynen iletiyoruz
        });

        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }

        // xAI'dan gelen cevabı frontend'e gönderiyoruz
        return res.status(200).json(data);
    } catch (error) {
        console.error("Vercel Function Error:", error);
        return res.status(500).json({ 
            error: { message: 'Grok API ile iletişim kurulamadı. Sunucu hatası.' }
        });
    }
}

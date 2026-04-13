// OpenAI / GenAI Gateway CORS 프록시 서버
// Figma 플러그인(origin: null)에서 OpenAI API를 호출하기 위한 중계 서버
//
// 사용법:
//   npm install
//   npm start
//
// 플러그인 설정:
//   프로바이더: "사내 GenAI Gateway"
//   Gateway URL: "http://localhost:3000"  (또는 배포된 서버 URL)
//   PAT 토큰: 사내 발급 키

// 사내 인증서(EureCA) 신뢰 문제 우회
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

// 모든 origin 허용 (Figma 플러그인 origin: null 포함)
app.use(cors());
app.use(express.json({ limit: "50mb" }));

// 상태 확인
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "OpenAI CORS Proxy is running" });
});

// API 프록시
app.post(["/", "/v1/chat/completions", "/chat/completions"], async (req, res) => {
  // 목적지: GenAI Gateway (사내 → 사내 통신, Egress 제한 없음)
  const targetEndpoint = "https://genai-gateway.flava-cloud-dev.com/v1/chat/completions";

  const authHeader = req.headers["authorization"];
  if (!authHeader) {
    return res.status(401).json({ error: "Authorization header is required" });
  }

  console.log("[Proxy] 요청 수신 → GenAI Gateway로 전달 중...");
  console.log("[Proxy] model:", req.body.model);

  try {
    const response = await fetch(targetEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": authHeader,
      },
      body: JSON.stringify(req.body),
    });

    console.log("[Proxy] Gateway 응답 status:", response.status);

    // 응답 본문을 텍스트로 먼저 읽기
    const rawText = await response.text();
    console.log("[Proxy] Gateway 응답 길이:", rawText.length, "bytes");
    if (rawText.length < 500) console.log("[Proxy] Gateway 응답:", rawText);

    // JSON 파싱 시도
    let data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      console.error("[Proxy] JSON 파싱 실패. 원본 응답:", rawText.slice(0, 500));
      return res.status(502).json({ error: { message: "Gateway 응답 파싱 실패: " + rawText.slice(0, 200) } });
    }

    res.status(response.status).json(data);
  } catch (err) {
    console.error("[Proxy Error]", err.message);
    console.error("[Proxy Error Stack]", err.stack);
    console.error("[Proxy Error Cause]", err.cause);
    res.status(502).json({ error: { message: "프록시 오류: " + err.message + " | cause: " + (err.cause || "none") } });
  }
});

app.listen(PORT, () => {
  console.log(`\n✅ CORS Proxy 실행 중: http://localhost:${PORT}`);
  console.log(`📡 중계 대상: GenAI Gateway Dev (genai-gateway.flava-cloud-dev.com)`);
  console.log(`\n플러그인 설정에서 Gateway URL을 http://localhost:${PORT} 로 설정하세요\n`);
});

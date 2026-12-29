// The invented class of the walkthrough and its practice screen. Nobody here is real, and the server knows none of it.
const EXAMPLE = {
  name: 'Data Structures CSE', password: 'cricket42',
  students: 'Aarav Shah,Meera Joshi,Yash Verma,Kavya Gupta,Om Jain,Ritika Rao,Rohan Desai,Sneha Bhatt,Nikhil Mishra,Neha Thakkar,Tejas Kulkarni,Isha Reddy,Dev Patel,Ananya Nair,Harsh Mehta,Pooja Iyer,Arjun Singh,Diya Kapoor,Karan Malhotra,Riya Sinha,Vivek Tiwari,Simran Kaur,Aditya Bose,Tanvi Pillai'.split(',').map((name, i) => ({ roll: 'UI25CS' + String(i + 1).padStart(2, '0'), name })),
  absent: [6, 11, 18], // whose phones never scan; the first one sends a request, the second one is marked by hand
  // QR codes made up for the picture. Scanning one does nothing.
  qr: [
    { size: 29, bits: '/q77/BFoEG60xrt0hOXbp1ouwX8NB/qqr+AGAQCjX0kpYEyiBukGc5KZviAmwSCEWqo3bHIsvS/fTXPvXLKp+YJ60smcAYDiLfpT/YBA9F/6GqvwRlUVujaftdACBC66Iz8E1lof6kz7gA==' },
    { size: 29, bits: '/pEz/BU7UG6C2rt1wDXbpn0uwQ3ZB/qqr+AR6AC3Y9pc6BUGqNa9xXuyWrO8hpYeTw6miOLabDfc39MAQmosJZAsjYdGeqrwZWKN/oB21Ff6e2qQXMscugGv3dZdTS68mFME/FM/7C2WAA==' },
    { size: 29, bits: '/urz/BNY0G6s2rt0BBXbo4EuwU7RB/qqr+AICgCjJWkphjDiFIN6c5gkXihsjqC8yoo2PNrsqrL0TZq/RLEJ4UJ6/G2cWR2iLuzt/YBe1F/63KvwRBUVuib/tdONBC6nsz8EwRof7NT7gA==' },
    { size: 29, bits: '/pR7/BJUUG6tort052XbpnGuwVvhB/qqr+AJCwCjf4Eo6gviE63yc9hojiriY6C+t0I1iA4Mow3gTWZnFLJpBoJ37pmcQ1niL2CD/YByRF/7rqvwR+UVui9/tdCHBC64Uz8EnZof6nr7gA==' },
    { size: 29, bits: '/oZr/BM4EG632rt00LXbpAUuwVoNB/qqr+AHbACjROkrhsKiOt3kchj/HivwzqCUsGo2LsgsvpKhTbe6dLKlM4Jzj/mcA+CiLikH/YBkFF/7AavwSIEVuk7/tdHABC68sz8EU1of7Hz7gA==' },
    { size: 29, bits: '/sqr/BG6EG6q4rt09WXbocmuwUlFB/qqr+AHigCjWxEq5MziJ5yicnryDiG5uCCyJpI0uf4sv5sPTV6RTLKGM4J+78GcGpTiLbjl/YBadF/6I6vwSDEVuiaftdNKBC6g6z8E2hof6PT7gA==' },
    { size: 29, bits: '/swr/BbRUG6Furt12OXbpqGuwT2lB/qqr+AcXQC3VJJeppMGvtJbxbsKurdnVpZY6xKnXCdafxhQ38LYKmhIsFAvv5tGAs7wZ2CT/oBcRFf6ReqQWFccuikv3dexTS6yiFMEQ9M/7e2WAA==' },
    { size: 29, bits: '/pWL/BLa0G69drt08BXbp2AuwU/FB/qqr+AJAACjWVkuQ3BiPuSecruHji8kOaDoTg41fgqMogdPTSvujLCpXAJ63+Gca70iLmXn/YBmRF/6EavwRYUVui//tdIMBC60cz8EnJof79L7gA==' },
    { size: 29, bits: '/sSz/BFD0G60hLt0U0XbpeCuwXmtB/qqr+AFQACjBkEs6f7iGN+ccwrdfiagwaCQVSY2qFKsvwVNTe+hhLMJpgJ0qU2cUExiLjc9/YBVhF/6/KvwSvUVum6ftdFpBC6o6z8EcVof7Kj7gA==' },
    { size: 29, bits: '/qF7/BMXUG6mCrt0ObXbobSuwVUxB/qqr+AJ/QCjM3Eorz5iHsRIctCDDiQ9+aCcCBI3K6NsqzJ7Tbp19LNJ40J/p22ccpiiLba9/YBQVF/7eqvwTg0Vuhf/tdEpBC6gKz8EaBof7+L7gA==' },
    { size: 29, bits: '/ser/BAkEG6KTrt1pPXbqVeuwU7JB/qqr+AeCgCLhFfPKtHlB7hkS0qi4Bu7E1E++yZFSaiPK4Jgrk92g62J4EVFkTekadhsHvqp/ABHrG/6YWpwQ+UWurcfrdH2wy6PfQcEYJQv69SKAA==' },
    { size: 29, bits: '/gOr/BZSEG61iLt1IbXbpXyuwQodB/qqr+AVDACCtTZyju93bos0qNGhTyKjl6CuLIZ3jW+BEakbGBe+f9yBZUZ+lJWdClXjKiLi+wB5ZEv5Y+pQSzUVuj9/tdNMAC6Y7eUEKE9P7qtNAA==' }]
};

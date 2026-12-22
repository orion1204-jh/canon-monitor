# Mercedes-AMG F1 3D 스튜디오

바닐라 Three.js로 만든 인터랙티브 F1 레이스카 뷰어입니다. 지오메트리·텍스처·환경맵을 모두 코드로 생성하며, `index.html` 하나에 Three.js까지 들어 있어 외부 요청 없이 파일을 바로 열어도 동작합니다. (팬 메이드이며 Mercedes-AMG, Petronas, Pirelli와 무관합니다.)

```bash
npm install && npm run build   # src/ → index.html
```

| 파일 | 내용 |
| --- | --- |
| `src/geo.js` | 로프트, 곡면 판, 익형, 스윕 등 형상 도구 |
| `src/textures.js` | 카본, 아스팔트, 타이어, 리버리, 데칼 캔버스 |
| `src/materials.js` | PBR 재질 |
| `src/body.js` | 노즈·터브, 엔진 커버, 사이드포드, 리버리 |
| `src/cockpit.js` | 헤일로, 시트, 헤드레스트, 스티어링 휠 |
| `src/aero.js` | 프런트·리어 윙, DRS, 플로어, 디퓨저 |
| `src/wheels.js` | 타이어, 림, 브레이크, 서스펜션 |
| `src/stage.js` | 조명 모드, PMREM 환경맵, 바닥, 접촉 그림자 |
| `src/main.js` | 카메라, 조작, 렌더 루프 |

좌표계는 +x 전방, +y 위, +z 차량 우측이고 단위는 m입니다.

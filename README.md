# Orca Nuna · 오르카 누나

오르카 작업에 내 답이 필요할 때 손을 흔들어 알려 주는 데스크톱 친구예요.

<p align="center">
  <img src="docs/screenshots/hero.png" width="330" alt="Nuna waves and says in Korean, “I'm here. Let's get started!”">
</p>

Nuna lives on your macOS or Windows desktop. She checks Orca through its local CLI and waves when a bot needs your reply.

- **Seven states** show when work starts, finishes, stalls or needs your attention.
- **Greetings** change with the time of day, on launch and when your computer wakes.
- **Work reports** open with a click on Nuna. Click a row to copy its item reference or title.
- **Personalize her speech** with a name and your own lines. Bubbles support Korean and English. The menus and report stay in Korean.

![Nuna without glasses in seven poses, from left to right — idle, working, needs you, waiting, done, limit and night](docs/screenshots/states.png)

## Install

[한국어](#한국어) · [English](#english)

### 한국어

#### macOS

1. **Apple 메뉴 > 이 Mac에 관하여**에서 칩 또는 프로세서 종류를 확인하세요.
2. [Releases 페이지](https://github.com/Sparkle141/orca-nuna-pet/releases)에서 Apple Silicon용 `OrcaNuna-0.1.0-mac-arm64.dmg` 또는 Intel용 `OrcaNuna-0.1.0-mac-x64.dmg`를 다운로드하세요.
3. 다운로드한 DMG 파일을 더블 클릭하세요.
4. **Orca Nuna.app**을 **응용 프로그램** 폴더에 복사하세요.
5. **응용 프로그램** 폴더에서 **Orca Nuna**를 실행하세요.

   > **Gatekeeper 경고** · Apple 개발자 ID 서명 및 공증이 없는 버전이므로 파일의 출처와 내용을 신뢰할 수 있을 때만 [Apple의 안내](https://support.apple.com/ko-kr/102445)에 따라 진행하세요.

6. 개발자를 확인할 수 없다는 경고가 뜨면 **시스템 설정 > 개인정보 보호 및 보안**으로 이동하세요.
7. **Orca Nuna** 옆의 **그래도 열기**를 선택하세요.

#### Windows x64

1. [Releases 페이지](https://github.com/Sparkle141/orca-nuna-pet/releases)에서 `OrcaNuna-0.1.0-win-x64-setup.exe`를 다운로드하세요.
2. 설치 파일을 실행하세요.
3. [SmartScreen](https://learn.microsoft.com/ko-kr/windows/apps/package-and-deploy/publish-first-app) 경고가 뜨면 서명되지 않은 이 파일의 출처를 확인하세요.
4. 파일을 신뢰할 수 있을 때만 **추가 정보 > 실행**을 선택하세요.

**무설치 ZIP**

1. [Releases 페이지](https://github.com/Sparkle141/orca-nuna-pet/releases)에서 `OrcaNuna-0.1.0-win-x64.zip`을 다운로드하세요.
2. 원하는 폴더에 ZIP 파일 전체의 압축을 해제하세요.
3. 압축을 푼 폴더에서 `Orca Nuna.exe`를 실행하세요.
4. SmartScreen 경고가 뜨면 위의 Windows 설치 단계 3~4를 참고하세요.

#### Orca 연결

1. 실시간 작업 보고를 받으려면 같은 컴퓨터에 Orca를 설치하세요.
2. Orca를 실행하세요.
3. 봇을 사용할 수 있는 계정으로 로그인하세요.
4. 작업을 확인하는 동안 Orca를 실행 상태로 유지하세요.

| 운영체제 | 누나가 Orca CLI를 찾는 순서 |
| --- | --- |
| macOS | `/Applications/Orca.app/Contents/Resources/bin/orca` |
| Windows | `%LOCALAPPDATA%\Programs\Orca\resources\bin\orca.exe` → `%ProgramFiles%\Orca\resources\bin\orca.exe` → `PATH`의 `orca.exe` |

다른 위치에 설치했다면 누나를 종료한 상태에서 `nuna.json`의 `cliPath`에 CLI 실행 파일의 전체 경로를 지정하세요.

| Orca 연결 상태 | 누나의 동작 |
| --- | --- |
| 처음부터 연결 불가 | 인사와 기본 애니메이션 유지, 빈 보고서 |
| 사용 중 연결 끊김 | 이번 실행 중 마지막으로 확인한 작업 목록 유지 |
| 두 경우 모두 | 보고서와 트레이 아이콘 도움말에 **Orca unreachable** 표시 |

#### 설정과 말풍선

첫 실행 후 아래 폴더에서 설정 파일 `nuna.json`을 확인하세요.

| 운영체제 | `nuna.json`과 `lines.json`의 위치 |
| --- | --- |
| macOS | `~/Library/Application Support/Orca Nuna/` |
| Windows | `%APPDATA%\Orca Nuna` |

1. 누나를 클릭하세요.
2. **이름**에 원하는 호칭을 입력하세요.
3. **저장**을 선택하세요.
4. **말풍선 언어**에서 **한국어** 또는 **English**를 선택하세요.
5. `lines.json`을 처음 만들거나 위치를 확인하려면 **문구 파일 열기**를 선택하세요.
6. 새 문구를 적용하려면 `lines.json`을 UTF-8로 저장하세요.

#### 삭제

**macOS**

1. 메뉴 막대의 고양이 아이콘 메뉴에서 **종료**를 선택하세요.
2. **응용 프로그램** 폴더의 **Orca Nuna.app**을 휴지통으로 이동하세요.
3. 설정과 직접 작성한 문구까지 지우려면 `~/Library/Application Support/Orca Nuna/` 폴더를 삭제하세요.

**Windows**

1. 시스템 트레이의 고양이 아이콘을 마우스 오른쪽 버튼으로 클릭하세요.
2. **종료**를 선택하세요.
3. 설치 버전은 **설정 > 앱 > 설치된 앱 > Orca Nuna > … > 제거**를 선택하세요.
4. 무설치 버전은 압축을 푼 폴더를 삭제하세요.
5. 설정과 직접 작성한 문구까지 지우려면 `%APPDATA%\Orca Nuna` 폴더를 삭제하세요.

#### 소스에서 빌드

1. npm이 포함된 Node.js 22.12.0 이상을 설치하세요.
2. 저장소 최상위 폴더에서 `cd app`을 실행하세요.
3. `npm ci`로 의존성을 설치하세요.
4. `npm run setup`으로 캐릭터 이미지와 PixiJS 파일을 준비하세요.
5. `npm start`로 누나를 실행하세요.
6. 고양이 아이콘 메뉴에서 **종료**를 선택하세요.
7. `npm test`로 테스트를 실행하세요.
8. 현재 운영체제용 패키지를 만들려면 `npm run dist`를 실행하세요.
9. `app/dist/` 폴더에서 결과물을 확인하세요.

### English

#### macOS

1. Check the chip or processor under **Apple menu > About This Mac**.
2. Download `OrcaNuna-0.1.0-mac-arm64.dmg` for Apple silicon or `OrcaNuna-0.1.0-mac-x64.dmg` for Intel from [Releases](https://github.com/Sparkle141/orca-nuna-pet/releases).
3. Double-click the downloaded DMG.
4. Copy **Orca Nuna.app** to **Applications**.
5. Open **Orca Nuna** from **Applications**.

   > **Gatekeeper warning** · This build has no Apple Developer ID signature or notarization. Follow [Apple’s guidance](https://support.apple.com/en-us/102445) only if you trust the source and file.

6. If macOS cannot verify the developer, go to **System Settings > Privacy & Security**.
7. Select **Open Anyway** next to **Orca Nuna**.

#### Windows x64 installer

1. Download `OrcaNuna-0.1.0-win-x64-setup.exe` from [Releases](https://github.com/Sparkle141/orca-nuna-pet/releases).
2. Run the installer.
3. If [SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/publish-first-app) warns you, verify the source of this unsigned file.
4. Select **More info > Run anyway** only if you trust the file.

**Portable ZIP**

1. Download `OrcaNuna-0.1.0-win-x64.zip` from [Releases](https://github.com/Sparkle141/orca-nuna-pet/releases).
2. Extract the entire ZIP to a folder of your choice.
3. Run `Orca Nuna.exe` from the extracted folder.
4. If SmartScreen warns you, follow steps 3–4 above.

#### Connect to Orca

1. Install Orca on the same computer for live work reports.
2. Launch Orca.
3. Sign in with an account that has access to your bots.
4. Keep Orca running while monitoring work.

| OS | Where Nuna looks for the Orca CLI, in order |
| --- | --- |
| macOS | `/Applications/Orca.app/Contents/Resources/bin/orca` |
| Windows | `%LOCALAPPDATA%\Programs\Orca\resources\bin\orca.exe` → `%ProgramFiles%\Orca\resources\bin\orca.exe` → `orca.exe` on `PATH` |

For a custom installation, set `cliPath` in `nuna.json` to the full CLI executable path while Nuna is closed.

Nuna still greets you and stays on your desktop without Orca. If the CLI is unreachable, the report and tray tooltip show **Orca unreachable**. The panel keeps the last results from this session or stays empty if there are none.

#### Settings and speech

After the first launch, find the settings file `nuna.json` in the folder below.

| OS | Folder for `nuna.json` and `lines.json` |
| --- | --- |
| macOS | `~/Library/Application Support/Orca Nuna/` |
| Windows | `%APPDATA%\Orca Nuna` |

1. Click Nuna.
2. Enter what she should call you in **이름** (Name).
3. Select **저장** (Save).
4. Choose **한국어** or **English** under **말풍선 언어** (Bubble language).
5. Select **문구 파일 열기** to create or reveal `lines.json`.
6. Save your edits to `lines.json` as UTF-8 to change future bubbles.

#### Uninstall

**macOS**

1. Select **종료** (Quit) from the cat icon menu in the menu bar.
2. Move **Orca Nuna.app** from **Applications** to the Trash.
3. To remove your settings and custom lines too, delete `~/Library/Application Support/Orca Nuna/`.

**Windows**

1. Right-click the cat icon in the system tray.
2. Select **종료** (Quit).
3. For the installed version, select **Settings > Apps > Installed apps > Orca Nuna > … > Uninstall**.
4. For the portable version, delete the extracted folder.
5. To remove your settings and custom lines too, delete `%APPDATA%\Orca Nuna`.

#### Build from source

1. Install Node.js 22.12.0 or later with npm.
2. Run `cd app` from the repository root.
3. Install dependencies with `npm ci`.
4. Prepare the artwork and PixiJS files with `npm run setup`.
5. Launch Nuna with `npm start`.
6. Select **종료** (Quit) from the cat icon menu.
7. Run the tests with `npm test`.
8. Build packages for your current OS with `npm run dist`.
9. Find the packages in `app/dist/`.

## Work report

<img src="docs/screenshots/report.png" width="550" alt="Nuna beside a fictional postcard project with a design choice awaiting a reply and a worker in progress">

Click Nuna to open or close the report. Drag her to move her, or scroll over her to change her size. The cat icon menu also has a click-through mode, quiet hours and a mute option.

## Custom lines

<img src="docs/screenshots/customization.png" width="450" alt="The name prompt and a lines.json example that uses the saved name and bot in a Korean completion message">

Nuna stores your preferences in `nuna.json` on first launch. You can override a single line in `lines.json` and keep the other defaults. See the [customization guide](app/README.md#customize-speech) for the full list of keys, placeholders and English examples.

[Watch all seven poses](app/docs/m2-states.mp4) · [Explore the artwork](design/sheets/v3/README.md)

## License

The code and original v3 artwork are covered by the [MIT License](LICENSE).

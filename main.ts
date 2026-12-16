import {
	App,
	Plugin,
	PluginSettingTab,
	Setting,
	Notice,
	TFile,
	TAbstractFile,
	MarkdownView,
	Menu,
	Editor,
	ItemView,
	WorkspaceLeaf,
	Modal
} from 'obsidian';

// NotebookLM 웹뷰 타입
const NOTEBOOKLM_VIEW_TYPE = 'notebooklm-webview';

// 노트북 정보 인터페이스
interface NotebookInfo {
	id: string;
	title: string;
	url: string;
	viewType?: 'rpc' | 'table' | 'projectButton' | 'matcard' | 'link';
}

type SourceAddMethod = 'dom' | 'api';

interface StarNotebookLMSettings {
	language: 'auto' | 'ko' | 'en';
	includeMetadata: boolean;
	includeFrontmatter: boolean;
	sourceAddMethod: SourceAddMethod; // 'dom' = DOM 조작, 'api' = API 직접 호출
}

const DEFAULT_SETTINGS: StarNotebookLMSettings = {
	language: 'auto',
	includeMetadata: true,
	includeFrontmatter: false,
	sourceAddMethod: 'api' // 기본값: API 방식
};

type LangKey = 'ko' | 'en';

// Obsidian locale 감지
function detectLanguage(): LangKey {
	// moment.locale()은 Obsidian이 설정한 언어를 반환
	const locale = (window as any).moment?.locale?.() || navigator.language || 'en';
	return locale.startsWith('ko') ? 'ko' : 'en';
}

function getLanguage(setting: 'auto' | 'ko' | 'en'): LangKey {
	if (setting === 'auto') return detectLanguage();
	return setting;
}

const i18n: Record<LangKey, Record<string, string>> = {
	ko: {
		// ribbons & commands
		'ribbon.send': 'NotebookLM에 전송',
		'ribbon.open': 'NotebookLM 열기',
		'cmd.sendNote': '현재 노트를 NotebookLM에 전송',
		'cmd.sendSelection': '선택된 텍스트를 NotebookLM에 전송',
		'cmd.open': 'NotebookLM 열기',
		// context menus
		'menu.send': 'NotebookLM에 전송',
		'menu.sendMulti': 'NotebookLM에 전송 ({count}개)',
		'menu.sendSelection': '선택 영역을 NotebookLM에 전송',
		// status bar
		'status.queue': '📋 Star: {count}',
		'status.queueTooltip': 'Star NotebookLM\n대기열: {count}개',
		'status.ready': '📘 Star NLM',
		'status.readyTooltip': 'Star NotebookLM 준비됨',
		// notices
		'notice.selectText': '텍스트를 선택해주세요',
		'notice.noActiveNote': '활성 노트가 없습니다',
		'notice.fetchingNotebooks': '노트북 목록을 가져오는 중...',
		'notice.movingToNotebook': '"{title}" 노트북으로 이동 중...',
		'notice.createNewManual': 'NotebookLM에서 새 노트북을 만들어주세요.\n노트가 대기열에 추가되었습니다.',
		'notice.preparingNotes': '{count}개 노트 준비 중...',
		'notice.sendingNotes': '"{title}" 노트북으로 {count}개 노트 전송 중...',
		'notice.creatingNotebook': '새 노트북 생성 중...',
		'notice.creatingNotebookAPI': '새 노트북 생성 중 (API)...',
		'notice.notebookCreated': '✅ 노트북 "{title}" 생성 완료!',
		'notice.waitingNotebook': '새 노트북이 생성되면 소스가 자동 추가됩니다.\n잠시 기다려주세요...',
		'notice.notebookCreateFailed': '새 노트북 생성에 실패했습니다. 수동으로 생성해주세요.',
		'notice.addingTextSource': '"{title}" 텍스트 소스 API로 추가 중...',
		'notice.selectNotebookFirst': '노트북을 먼저 선택해주세요.',
		'notice.noAuthToken': '인증 토큰을 찾을 수 없습니다. DOM 방식으로 전환...',
		'notice.textSourceAdded': '✅ "{title}" 텍스트 소스 추가 완료!',
		'notice.apiFailed': 'API 실패. DOM 방식으로 재시도...',
		'notice.addingUrlSource': '"{title}" URL 소스 API로 추가 중...',
		'notice.urlSourceAdded': '✅ "{title}" URL 소스 추가 완료!',
		'notice.addingDomSource': '"{title}" DOM 방식으로 소스 추가 중...',
		'notice.sourceAdded': '✅ "{title}" 소스가 추가되었습니다!',
		'notice.manualInsert': '📝 텍스트 입력 완료!\n"삽입" 버튼을 클릭해주세요.',
		'notice.clipboardFallback': '📋 자동 입력 실패. 클립보드에 복사됨.\n\nCmd+V로 붙여넣기 후 삽입 클릭',
		'notice.clipboardCopied': '📋 "{title}" 클립보드에 복사됨.\n\n수동으로 붙여넣기 해주세요.',
		'notice.sourceAddFailed': '소스 추가에 실패했습니다.',
		'notice.linkSourceAdded': '✅ "{title}" 링크 소스가 추가되었습니다!\n({link})',
		'notice.manualUrlInsert': '📝 URL 입력 완료!\n"삽입" 버튼을 클릭해주세요.',
		'notice.urlClipboardFallback': '📋 자동 입력 실패. URL이 클립보드에 복사됨.\n\n{link}',
		'notice.urlClipboardCopied': '📋 "{title}" URL이 클립보드에 복사됨.\n\n수동으로 붙여넣기 해주세요.',
		'notice.linkAddFailed': '링크 소스 추가에 실패했습니다.',
		'notice.webviewNotOpen': 'NotebookLM 웹뷰가 열려있지 않습니다.\n먼저 NotebookLM을 열어주세요.',
		'notice.collectingDom': 'DOM 정보 수집 중...',
		'notice.domSaved': 'DOM 정보가 {path}에 저장되었습니다.\n\n버튼 {buttons}개\n노트북 링크 {links}개\n입력필드 {inputs}개\n다이얼로그 {dialogs}개',
		'notice.domFailed': 'DOM 정보 수집 실패: {error}',
		'notice.emptyQueue': '대기열이 비어있습니다',
		'notice.selectNotebook': '먼저 노트북을 선택해주세요',
		'notice.addingFromQueue': '"{title}" 추가 중...',
		'notice.addedFromQueue': '"{title}" 추가 완료!',
		'notice.batchProgress': '추가 중... ({current}/{total}) - {title}',
		'notice.batchAllSuccess': '✅ {count}개 노트 모두 추가 완료!',
		'notice.batchPartial': '완료! 성공: {success}개, 실패: {failed}개',
		'notice.refreshFailed': '노트북 목록 가져오기 실패. NotebookLM 웹뷰가 로드되었는지 확인해주세요.',
		// modal
		'modal.selectNotebook': '노트북 선택',
		'modal.loading': '로딩 중...',
		'modal.refresh': '새로고침',
		'modal.whereToAdd': '"{title}" 노트를 어디에 추가할까요?',
		'modal.newNotebook': '새 노트북',
		'modal.createNew': '새 노트북 만들기',
		'modal.createNewDesc': 'NotebookLM에서 새 노트북을 생성합니다',
		'modal.existingNotebooks': '기존 노트북 ({count}개)',
		'modal.noNotebooks': '기존 노트북을 찾을 수 없습니다.',
		'modal.noNotebooksHint': 'NotebookLM 웹뷰가 완전히 로드된 후 위의 <strong>새로고침</strong> 버튼을 눌러주세요.',
		'modal.cancel': '취소',
		// settings
		'settings.title': 'Star NotebookLM 설정',
		'settings.language': '언어',
		'settings.languageDesc': '플러그인 UI 언어',
		'settings.langAuto': '자동 감지',
		'settings.langKo': '한국어',
		'settings.langEn': 'English',
		'settings.includeMetadata': '메타데이터 포함',
		'settings.includeMetadataDesc': '노트 전송 시 생성/수정 시간, 태그 등 메타데이터 포함',
		'settings.includeFrontmatter': 'Frontmatter 포함',
		'settings.includeFrontmatterDesc': '노트 전송 시 YAML frontmatter 포함',
		'settings.sourceMethod': '소스 추가 방식',
		'settings.sourceMethodDesc': 'NotebookLM에 소스를 추가하는 방식을 선택합니다',
		'settings.sourceApi': 'API 직접 호출 (빠름, 권장)',
		'settings.sourceDom': 'DOM 조작 (안정적)',
		'settings.usage': '사용법',
		'settings.usage1': '1. 왼쪽 리본의 책 아이콘(book-open)을 클릭하여 NotebookLM 패널을 엽니다.',
		'settings.usage2': '2. NotebookLM 패널에서 Google 계정으로 로그인합니다.',
		'settings.usage3': '3. 노트를 전송하는 방법:',
		'settings.usageMethod1': '리본의 전송 아이콘(send) 클릭',
		'settings.usageMethod2': '파일 탐색기에서 노트 우클릭 → "NotebookLM에 전송"',
		'settings.usageMethod3': '에디터에서 우클릭 → "NotebookLM에 전송" (전체 노트)',
		'settings.usageMethod4': '텍스트 선택 후 우클릭 → "선택 영역을 NotebookLM에 전송"',
		'settings.usage4': '4. 노트북 선택 모달에서 기존 노트북을 선택하거나 새로 만듭니다.',
		// view
		'view.displayText': 'NotebookLM',
		'view.refresh': '🔄 새로고침',
		'view.notebookList': '📚 노트북 목록',
	},
	en: {
		'ribbon.send': 'Send to NotebookLM',
		'ribbon.open': 'Open NotebookLM',
		'cmd.sendNote': 'Send current note to NotebookLM',
		'cmd.sendSelection': 'Send selected text to NotebookLM',
		'cmd.open': 'Open NotebookLM',
		'menu.send': 'Send to NotebookLM',
		'menu.sendMulti': 'Send to NotebookLM ({count})',
		'menu.sendSelection': 'Send selection to NotebookLM',
		'status.queue': '📋 Star: {count}',
		'status.queueTooltip': 'Star NotebookLM\nQueue: {count}',
		'status.ready': '📘 Star NLM',
		'status.readyTooltip': 'Star NotebookLM Ready',
		'notice.selectText': 'Please select some text',
		'notice.noActiveNote': 'No active note',
		'notice.fetchingNotebooks': 'Fetching notebook list...',
		'notice.movingToNotebook': 'Moving to "{title}" notebook...',
		'notice.createNewManual': 'Please create a new notebook in NotebookLM.\nNote has been added to the queue.',
		'notice.preparingNotes': 'Preparing {count} notes...',
		'notice.sendingNotes': 'Sending {count} notes to "{title}" notebook...',
		'notice.creatingNotebook': 'Creating new notebook...',
		'notice.creatingNotebookAPI': 'Creating new notebook (API)...',
		'notice.notebookCreated': '✅ Notebook "{title}" created!',
		'notice.waitingNotebook': 'Source will be added automatically when notebook is ready.\nPlease wait...',
		'notice.notebookCreateFailed': 'Failed to create notebook. Please create one manually.',
		'notice.addingTextSource': 'Adding "{title}" as text source via API...',
		'notice.selectNotebookFirst': 'Please select a notebook first.',
		'notice.noAuthToken': 'Auth token not found. Switching to DOM method...',
		'notice.textSourceAdded': '✅ "{title}" text source added!',
		'notice.apiFailed': 'API failed. Retrying with DOM method...',
		'notice.addingUrlSource': 'Adding "{title}" as URL source via API...',
		'notice.urlSourceAdded': '✅ "{title}" URL source added!',
		'notice.addingDomSource': 'Adding "{title}" via DOM method...',
		'notice.sourceAdded': '✅ "{title}" source added!',
		'notice.manualInsert': '📝 Text input complete!\nPlease click the "Insert" button.',
		'notice.clipboardFallback': '📋 Auto-input failed. Copied to clipboard.\n\nUse Cmd+V to paste, then click Insert',
		'notice.clipboardCopied': '📋 "{title}" copied to clipboard.\n\nPlease paste manually.',
		'notice.sourceAddFailed': 'Failed to add source.',
		'notice.linkSourceAdded': '✅ "{title}" link source added!\n({link})',
		'notice.manualUrlInsert': '📝 URL input complete!\nPlease click the "Insert" button.',
		'notice.urlClipboardFallback': '📋 Auto-input failed. URL copied to clipboard.\n\n{link}',
		'notice.urlClipboardCopied': '📋 "{title}" URL copied to clipboard.\n\nPlease paste manually.',
		'notice.linkAddFailed': 'Failed to add link source.',
		'notice.webviewNotOpen': 'NotebookLM webview is not open.\nPlease open NotebookLM first.',
		'notice.collectingDom': 'Collecting DOM info...',
		'notice.domSaved': 'DOM info saved to {path}.\n\nButtons: {buttons}\nNotebook links: {links}\nInputs: {inputs}\nDialogs: {dialogs}',
		'notice.domFailed': 'DOM collection failed: {error}',
		'notice.emptyQueue': 'Queue is empty',
		'notice.selectNotebook': 'Please select a notebook first',
		'notice.addingFromQueue': 'Adding "{title}"...',
		'notice.addedFromQueue': '"{title}" added!',
		'notice.batchProgress': 'Adding... ({current}/{total}) - {title}',
		'notice.batchAllSuccess': '✅ All {count} notes added!',
		'notice.batchPartial': 'Done! Success: {success}, Failed: {failed}',
		'notice.refreshFailed': 'Failed to fetch notebooks. Make sure NotebookLM webview is loaded.',
		'modal.selectNotebook': 'Select Notebook',
		'modal.loading': 'Loading...',
		'modal.refresh': 'Refresh',
		'modal.whereToAdd': 'Where to add "{title}"?',
		'modal.newNotebook': 'New Notebook',
		'modal.createNew': 'Create New Notebook',
		'modal.createNewDesc': 'Create a new notebook in NotebookLM',
		'modal.existingNotebooks': 'Existing Notebooks ({count})',
		'modal.noNotebooks': 'No existing notebooks found.',
		'modal.noNotebooksHint': 'Please wait for NotebookLM webview to fully load, then click <strong>Refresh</strong> above.',
		'modal.cancel': 'Cancel',
		'settings.title': 'Star NotebookLM Settings',
		'settings.language': 'Language',
		'settings.languageDesc': 'Plugin UI language',
		'settings.langAuto': 'Auto Detect',
		'settings.langKo': '한국어',
		'settings.langEn': 'English',
		'settings.includeMetadata': 'Include Metadata',
		'settings.includeMetadataDesc': 'Include creation/modification time, tags when sending notes',
		'settings.includeFrontmatter': 'Include Frontmatter',
		'settings.includeFrontmatterDesc': 'Include YAML frontmatter when sending notes',
		'settings.sourceMethod': 'Source Add Method',
		'settings.sourceMethodDesc': 'Method to add sources to NotebookLM',
		'settings.sourceApi': 'API Direct Call (fast, recommended)',
		'settings.sourceDom': 'DOM Manipulation (stable)',
		'settings.usage': 'Usage',
		'settings.usage1': '1. Click the book icon (book-open) in the left ribbon to open NotebookLM panel.',
		'settings.usage2': '2. Log in with your Google account in the NotebookLM panel.',
		'settings.usage3': '3. Ways to send notes:',
		'settings.usageMethod1': 'Click the send icon in the ribbon',
		'settings.usageMethod2': 'Right-click a note in file explorer → "Send to NotebookLM"',
		'settings.usageMethod3': 'Right-click in editor → "Send to NotebookLM" (full note)',
		'settings.usageMethod4': 'Select text, right-click → "Send selection to NotebookLM"',
		'settings.usage4': '4. In the notebook selection modal, choose an existing notebook or create new.',
		'view.displayText': 'NotebookLM',
		'view.refresh': '🔄 Refresh',
		'view.notebookList': '📚 Notebooks',
	}
};

// 현재 언어 설정 (플러그인 로드 시 설정됨)
let currentLang: LangKey = 'ko';

function t(key: string, params?: Record<string, string | number>): string {
	let text = i18n[currentLang]?.[key] || i18n['en']?.[key] || key;
	if (params) {
		for (const [k, v] of Object.entries(params)) {
			text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
		}
	}
	return text;
}

interface NoteData {
	title: string;
	content: string;
	path: string;
	shareLink?: string; // share_link frontmatter property
	metadata?: {
		created?: number;
		modified?: number;
		tags?: string[];
	};
}

interface QueuedNote {
	id: string;
	note: NoteData;
	timestamp: number;
	status: 'pending' | 'sent' | 'failed';
}

export default class StarNotebookLMPlugin extends Plugin {
	settings: StarNotebookLMSettings;
	statusBarItem: HTMLElement;
	noteQueue: Map<string, QueuedNote> = new Map();
	currentPageState: any = null;

	async onload() {
		await this.loadSettings();
		currentLang = getLanguage(this.settings.language);

		// NotebookLM 웹뷰 등록
		this.registerView(
			NOTEBOOKLM_VIEW_TYPE,
			(leaf) => new NotebookLMView(leaf, this)
		);

		// 상태바 아이템 추가
		this.statusBarItem = this.addStatusBarItem();
		this.updateStatusBar();

		// 리본 아이콘 추가 - 전송
		this.addRibbonIcon('send', t('ribbon.send'), async () => {
			await this.sendCurrentNoteToQueue();
		});

		// 리본 아이콘 추가 - NotebookLM 열기
		this.addRibbonIcon('book-open', t('ribbon.open'), async () => {
			await this.openNotebookLMView();
		});

		// 명령어 추가
		this.addCommand({
			id: 'send-to-notebooklm',
			name: t('cmd.sendNote'),
			editorCallback: async (editor: Editor, view: MarkdownView) => {
				await this.sendCurrentNoteToQueue();
			}
		});

		this.addCommand({
			id: 'send-selection-to-notebooklm',
			name: t('cmd.sendSelection'),
			editorCallback: async (editor: Editor, view: MarkdownView) => {
				const selection = editor.getSelection();
				if (selection) {
					await this.sendTextToQueue(selection, view.file?.basename || 'Selection');
				} else {
					new Notice(t('notice.selectText'));
				}
			}
		});


		this.addCommand({
			id: 'open-notebooklm',
			name: t('cmd.open'),
			callback: async () => {
				await this.openNotebookLMView();
			}
		});

		// 파일 메뉴에 항목 추가 (단일 파일)
		this.registerEvent(
			this.app.workspace.on('file-menu', (menu: Menu, file: TFile) => {
				if (file instanceof TFile && file.extension === 'md') {
					menu.addItem((item) => {
						item
							.setTitle(t('menu.send'))
							.setIcon('send')
							.onClick(async () => {
								await this.sendFileToQueue(file);
							});
					});
				}
			})
		);

		// 다중 파일 메뉴에 항목 추가 (Obsidian 1.4.10+)
		this.registerEvent(
			this.app.workspace.on('files-menu', (menu: Menu, files: TAbstractFile[], source: string) => {
				const mdFiles = files.filter(f => f instanceof TFile && f.extension === 'md') as TFile[];

				if (mdFiles.length > 1) {  // 2개 이상일 때만 표시
					menu.addItem((item) => {
						item
							.setTitle(t('menu.sendMulti', { count: mdFiles.length }))
							.setIcon('send')
							.onClick(async () => {
								await this.sendFilesToQueue(mdFiles);
							});
					});
				}
			})
		);

		// 에디터 메뉴에 항목 추가
		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor, view: MarkdownView) => {
				// 현재 노트 전송 (항상 표시)
				menu.addItem((item) => {
					item
						.setTitle(t('menu.send'))
						.setIcon('send')
						.onClick(async () => {
							await this.sendCurrentNoteToQueue();
						});
				});

				// 선택 영역 전송 (선택된 텍스트가 있을 때만)
				const selection = editor.getSelection();
				if (selection) {
					menu.addItem((item) => {
						item
							.setTitle(t('menu.sendSelection'))
							.setIcon('text-select')
							.onClick(async () => {
								await this.sendTextToQueue(selection, view.file?.basename || 'Selection');
							});
					});
				}
			})
		);

		// 설정 탭 추가
		this.addSettingTab(new StarNotebookLMSettingTab(this.app, this));
	}

	async onunload() {
		// cleanup
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	updateStatusBar() {
		const queueSize = this.noteQueue.size;
		if (queueSize > 0) {
			this.statusBarItem.setText(t('status.queue', { count: queueSize }));
			this.statusBarItem.setAttribute('title', t('status.queueTooltip', { count: queueSize }));
		} else {
			this.statusBarItem.setText(t('status.ready'));
			this.statusBarItem.setAttribute('title', t('status.readyTooltip'));
		}
	}

	// NotebookLM 웹뷰 열기
	async openNotebookLMView() {
		const existing = this.app.workspace.getLeavesOfType(NOTEBOOKLM_VIEW_TYPE);

		if (existing.length > 0) {
			// 이미 열려있으면 활성화
			this.app.workspace.revealLeaf(existing[0]);
		} else {
			// 오른쪽 사이드바에 열기
			const leaf = this.app.workspace.getRightLeaf(false);
			if (leaf) {
				await leaf.setViewState({
					type: NOTEBOOKLM_VIEW_TYPE,
					active: true,
				});
				this.app.workspace.revealLeaf(leaf);
			}
		}
	}

	// NotebookLM 웹뷰 가져오기
	getNotebookLMView(): NotebookLMView | null {
		const leaves = this.app.workspace.getLeavesOfType(NOTEBOOKLM_VIEW_TYPE);
		if (leaves.length > 0) {
			return leaves[0].view as NotebookLMView;
		}
		return null;
	}

	async getCurrentNote(): Promise<NoteData | null> {
		const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!activeView || !activeView.file) {
			return null;
		}
		return await this.getFileContent(activeView.file);
	}

	async getFileContent(file: TFile): Promise<NoteData> {
		let content = await this.app.vault.read(file);
		const cache = this.app.metadataCache.getFileCache(file);

		// share_link frontmatter 속성 추출
		let shareLink: string | undefined;
		if (cache?.frontmatter?.share_link) {
			shareLink = cache.frontmatter.share_link;
		}

		// Frontmatter 처리
		if (!this.settings.includeFrontmatter) {
			content = content.replace(/^---\n[\s\S]*?\n---\n/, '');
		}

		const note: NoteData = {
			title: file.basename,
			content: content.trim(),
			path: file.path,
			shareLink: shareLink
		};

		if (this.settings.includeMetadata) {
			note.metadata = {
				created: file.stat.ctime,
				modified: file.stat.mtime,
				tags: cache?.tags?.map(t => t.tag) || []
			};
		}

		return note;
	}

	async sendCurrentNoteToQueue() {
		const note = await this.getCurrentNote();
		if (!note) {
			new Notice(t('notice.noActiveNote'));
			return;
		}

		const notebooks = await this.prepareAndFetchNotebooks(t('notice.fetchingNotebooks'));
		this.showNotebookModal(note, notebooks);
	}

	// 노트북 선택 모달 표시
	async showNotebookSelectModal(note: NoteData) {

		// 웹뷰에서 노트북 목록 가져오기 시도
		let notebooks: NotebookInfo[] = [];

		const view = this.getNotebookLMView();
		if (view && view.webview) {
			try {
				const result = await view.webview.executeJavaScript(`
					(function() {
						const notebooks = [];
						document.querySelectorAll('a[href*="/notebook/"]').forEach(el => {
							const href = el.getAttribute('href');
							const match = href.match(/\\/notebook\\/([^/]+)/);
							if (match) {
								let title = el.textContent.trim();
								if (!title || title.length > 100) {
									const titleEl = el.querySelector('[class*="title"], h2, h3, span');
									if (titleEl) title = titleEl.textContent.trim();
								}
								if (title && !notebooks.find(n => n.id === match[1])) {
									notebooks.push({
										id: match[1],
										title: title || 'Untitled',
										url: 'https://notebooklm.google.com' + href
									});
								}
							}
						});
						return notebooks;
					})();
				`);
				notebooks = result || [];
			} catch (error) {
				console.error('[Star NotebookLM] 노트북 목록 가져오기 실패:', error);
			}
		}


		// 모달 표시
		const modal = new NotebookSelectModal(this.app, this, notebooks, note.title, async (selectedNotebook) => {
			// NotebookLM 웹뷰 열기
			await this.openNotebookLMView();
			const nlmView = this.getNotebookLMView();

			if (selectedNotebook) {
				// 기존 노트북 선택
				new Notice(t('notice.movingToNotebook', { title: selectedNotebook.title }));

				if (nlmView && nlmView.webview) {
					// 노트북으로 이동
					nlmView.webview.loadURL(selectedNotebook.url);

					// 대기열에 추가하고 자동 추가 시도
					this.addToQueue(note);

					// 잠시 후 소스 추가 시도
					setTimeout(() => {
						nlmView.addFromQueue();
					}, 3000);
				} else {
					this.addToQueue(note);
				}
			} else {
				// 새 노트북 만들기
				new Notice(t('notice.createNewManual'));
				this.addToQueue(note);

				if (nlmView && nlmView.webview) {
					// 노트북 목록 페이지로 이동
					nlmView.webview.loadURL('https://notebooklm.google.com');
				}
			}
		});

		modal.open();
	}

	async sendFileToQueue(file: TFile) {
		const note = await this.getFileContent(file);
		const notebooks = await this.prepareAndFetchNotebooks(t('notice.fetchingNotebooks'));
		this.showNotebookModal(note, notebooks);
	}

	// 다중 파일 대기열에 추가 (배치 전송)
	async sendFilesToQueue(files: TFile[]) {
		// 모든 파일 내용 로드
		const notes = await Promise.all(
			files.map(file => this.getFileContent(file))
		);

		const notebooks = await this.prepareAndFetchNotebooks(t('notice.preparingNotes', { count: notes.length }));
		this.showBatchNotebookModal(notes, notebooks);
	}

	private isRealNotebookId(id?: string | null): id is string {
		return Boolean(id && !/^(row|projectbtn)-/.test(id));
	}

	private async waitForWebviewPageReady(view: NotebookLMView, timeoutMs: number = 8000): Promise<void> {
		if (!view.webview) return;

		await view.waitForDomReady(timeoutMs);

		const deadline = Date.now() + timeoutMs;
		while (Date.now() < deadline) {
			try {
				const ready = await view.webview.executeJavaScript(`
					(function() {
						if (document.readyState !== 'complete') return false;
						if (window.WIZ_global_data && window.WIZ_global_data.SNlM0e) return true;
						var scripts = document.querySelectorAll('script');
						for (var i = 0; i < scripts.length; i++) {
							if ((scripts[i].textContent || '').indexOf('"SNlM0e":"') !== -1) return true;
						}
						return Boolean(
							document.querySelector('table.project-table, project-button.project-button, a[href*="/notebook/"]')
						);
					})();
				`);
				if (ready) return;
			} catch {
				// Ignore transient errors while page is transitioning
			}
			await this.delay(300);
		}
	}

	private async prepareAndFetchNotebooks(noticeText: string): Promise<NotebookInfo[]> {
		await this.openNotebookLMView();
		const view = this.getNotebookLMView();

		if (!view || !view.webview) {
			return [];
		}

		new Notice(noticeText);
		await view.waitForDomReady(8000);

		let currentUrl = '';
		try {
			currentUrl = view.webview.getURL() || '';
		} catch {
			currentUrl = '';
		}

		if (currentUrl.includes('accounts.google.com')) {
			return [];
		}

		if (currentUrl.startsWith('https://notebooklm.google.com')) {
			await this.waitForWebviewPageReady(view, 5000);
			try {
				const rpcNotebooks = await this.getNotebooksViaRPC(view);
				if (rpcNotebooks.length > 0) {
					return rpcNotebooks;
				}
			} catch {
				// Fall through to home page reload / DOM fallback
			}

			let pathname = '';
			try {
				pathname = new URL(currentUrl).pathname;
			} catch {
				pathname = '';
			}

			if (pathname !== '/' && pathname !== '') {
				view.webview.loadURL('https://notebooklm.google.com');
				await this.waitForWebviewPageReady(view, 8000);
				return await this.getNotebooksFromWebview();
			}

			try {
				return await this.getNotebooksViaDOM(view);
			} catch (error) {
				console.error('[Star NotebookLM] DOM 노트북 목록도 실패:', error);
				return [];
			}
		}

		view.webview.loadURL('https://notebooklm.google.com');
		await this.waitForWebviewPageReady(view, 8000);
		return await this.getNotebooksFromWebview();
	}

	private async waitForNotebookNavigation(view: NotebookLMView, expectedId?: string | null, timeoutMs: number = 10000): Promise<string | null> {
		if (!view.webview) return null;

		const checkScript = `
			(function() {
				var match = window.location.pathname.match(/\\/notebook\\/([^/]+)/);
				var notebookId = match ? match[1] : null;
				var hasAtToken = Boolean(window.WIZ_global_data && window.WIZ_global_data.SNlM0e);
				if (!hasAtToken) {
					var scripts = document.querySelectorAll('script');
					for (var i = 0; i < scripts.length; i++) {
						if ((scripts[i].textContent || '').indexOf('"SNlM0e":"') !== -1) {
							hasAtToken = true;
							break;
						}
					}
				}
				return {
					notebookId: notebookId,
					hasAtToken: hasAtToken,
					readyState: document.readyState
				};
			})();
		`;

		const deadline = Date.now() + timeoutMs;
		while (Date.now() < deadline) {
			try {
				const state = await view.webview.executeJavaScript(checkScript);
				if (state && state.notebookId) {
					const idMatches = !expectedId || state.notebookId === expectedId;
					if (idMatches && (state.hasAtToken || state.readyState === 'complete')) {
						return state.notebookId;
					}
				}
			} catch {
				// Ignore transient errors during page transitions
			}
			await this.delay(300);
		}

		try {
			const finalState = await view.webview.executeJavaScript(checkScript);
			return finalState?.notebookId || null;
		} catch {
			return null;
		}
	}

	private async navigateToNotebook(view: NotebookLMView, selected: NotebookInfo): Promise<string | null> {
		if (!view.webview) return null;

		const knownId = this.isRealNotebookId(selected.id) ? selected.id : null;

		if (selected.url) {
			let alreadyThere = false;
			if (knownId) {
				try {
					const currentUrl = view.webview.getURL() || '';
					alreadyThere = currentUrl.includes(`/notebook/${knownId}`);
				} catch {
					alreadyThere = false;
				}
			}

			if (!alreadyThere) {
				view.webview.loadURL(selected.url);
			}

			const navigatedId = await this.waitForNotebookNavigation(view, knownId, 10000);
			return navigatedId || knownId;
		}

		const clickResult = await view.webview.executeJavaScript(`
			(function() {
				var targetTitle = ${JSON.stringify(selected.title)}.replace(/\\s+/g, ' ').trim();
				var viewType = ${JSON.stringify(selected.viewType || 'table')};

				function normalize(str) {
					return (str || '').replace(/\\s+/g, ' ').trim();
				}

				function dispatchClick(el) {
					if (!el) return false;
					if (typeof el.click === 'function') {
						el.click();
					} else {
						el.dispatchEvent(new MouseEvent('click', {
							bubbles: true,
							cancelable: true,
							view: window
						}));
					}
					return true;
				}

				function clickContainer(container, fallbackEl, method) {
					var selector = method === 'table'
						? 'a[href*="/notebook/"]'
						: 'a[href*="/notebook/"], .primary-action-button, mat-card.project-button-card';
					var target = (container && container.querySelector(selector))
						|| container
						|| fallbackEl;
					dispatchClick(target);
					return { success: true, method: method };
				}

				// 방법 1: 테이블 행 클릭 (모바일 뷰)
				if (viewType === 'table') {
					var titleEls = document.querySelectorAll('.project-table-title, [class*="table-title"]');
					for (var i = 0; i < titleEls.length; i++) {
						var el = titleEls[i];
						if (normalize(el.textContent) === targetTitle) {
							var row = el.closest('tr');
							return clickContainer(row, el, 'table');
						}
					}
				}

				// 방법 2: project-button 클릭 (PC 뷰 카드)
				if (viewType === 'projectButton') {
					var projectButtons = document.querySelectorAll('project-button.project-button');
					for (var j = 0; j < projectButtons.length; j++) {
						var btn = projectButtons[j];
						var btnTitleEl = btn.querySelector('span.project-button-title, .project-button-title');
						if (btnTitleEl && normalize(btnTitleEl.textContent) === targetTitle) {
							return clickContainer(btn, btnTitleEl, 'projectButton');
						}
					}
				}

				// 방법 3: mat-card 클릭 (PC 뷰)
				if (viewType === 'matcard') {
					var matCards = document.querySelectorAll('mat-card.project-button-card');
					for (var k = 0; k < matCards.length; k++) {
						var card = matCards[k];
						var cardTitleEl = card.querySelector('span.project-button-title, .project-button-title');
						if (cardTitleEl && normalize(cardTitleEl.textContent) === targetTitle) {
							return clickContainer(card, cardTitleEl, 'matcard');
						}
					}
				}

				// 방법 4: 제목 텍스트로 클릭 가능한 요소 찾기 (폴백)
				var allElements = document.querySelectorAll('h1, h2, h3, span, a, div, [class*="title"], [role="button"]');
				for (var m = 0; m < allElements.length; m++) {
					var cand = allElements[m];
					if (normalize(cand.textContent) === targetTitle) {
						var clickable = cand.closest('a[href*="/notebook/"], [role="button"], button, mat-card, tr, project-button, [class*="card"], [class*="item"]') || cand;
						dispatchClick(clickable);
						return { success: true, method: 'fallback' };
					}
				}

				return { success: false, error: 'Notebook not found: ' + targetTitle };
			})();
		`);

		if (!clickResult?.success) {
			console.warn('[Star NotebookLM] Failed to click notebook element:', clickResult?.error || selected.title);
		}

		const navigatedId = await this.waitForNotebookNavigation(view, null, 10000);
		return navigatedId;
	}

	private async createNewNotebookFromHomeAndWait(view: NotebookLMView): Promise<string | null> {
		if (!view.webview) return null;

		// 새 노트북 만들기 버튼 클릭
		await view.webview.executeJavaScript(`
			(function() {
				var buttons = document.querySelectorAll('button');
				for (var i = 0; i < buttons.length; i++) {
					var btn = buttons[i];
					var text = (btn.textContent || '').toLowerCase();
					if (text.includes('만들기') || text.includes('create')) {
						btn.click();
						return true;
					}
				}
				return false;
			})();
		`);

		const createdId = await this.waitForNotebookNavigation(view, null, 10000);
		await this.delay(800);

		// 새 노트북이 생성되면 자동으로 소스 추가 다이얼로그가 열림
		// 이 다이얼로그를 닫고 API로 직접 소스 추가
		await view.webview.executeJavaScript(`
			(function() {
				var closeButtons = document.querySelectorAll('button[aria-label="닫기"], button[aria-label="Close"], mat-dialog-container button.close-button, .mat-mdc-dialog-container button[mat-dialog-close], mat-bottom-sheet-container button.close-button');
				for (var i = 0; i < closeButtons.length; i++) {
					var btn = closeButtons[i];
					if (btn.offsetParent !== null) {
						btn.click();
						return { success: true, method: 'closeButton' };
					}
				}

				var backdrop = document.querySelector('.cdk-overlay-backdrop, .mat-mdc-dialog-container + .cdk-overlay-backdrop');
				if (backdrop) {
					backdrop.click();
					return { success: true, method: 'backdrop' };
				}

				document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
				return { success: true, method: 'escape' };
			})();
		`);

		await this.delay(500);
		return createdId;
	}

	// 배치용 노트북 선택 모달 표시
	showBatchNotebookModal(notes: NoteData[], notebooks: NotebookInfo[]) {
		const modal = new NotebookSelectModal(
			this.app,
			this,
			notebooks,
			t('notice.preparingNotes', { count: notes.length }),  // 제목에 개수 표시
			async (selected: NotebookInfo | null) => {
				const view = this.getNotebookLMView();

				if (selected) {
					// 기존 노트북 선택
					new Notice(t('notice.sendingNotes', { title: selected.title, count: notes.length }));

					if (view && view.webview) {
						const notebookId = await this.navigateToNotebook(view, selected);
						await this.addSourcesToNotebook(view, notes, notebookId || undefined);
					}
				} else {
					// 새 노트북 만들기
					new Notice(t('notice.creatingNotebook'));

					if (view && view.webview) {
						const createdId = await this.createNewNotebookFromHomeAndWait(view);
						await this.addSourcesToNotebook(view, notes, createdId || undefined);
					}
				}
			}
		);
		modal.open();
	}

	// 배치 소스 추가 메서드
	async addSourcesToNotebook(view: NotebookLMView, notes: NoteData[], targetNotebookId?: string) {
		const total = notes.length;
		let success = 0;
		let failed = 0;

		for (let i = 0; i < notes.length; i++) {
			const note = notes[i];
			new Notice(t('notice.batchProgress', { current: i + 1, total, title: note.title }));

			try {
				await this.addSourceToNotebook(view, note, targetNotebookId);
				success++;
			} catch (error) {
				console.error(`[Star NotebookLM] Failed to add ${note.title}:`, error);
				failed++;
			}

			// API 과부하 방지를 위한 딜레이 (마지막 제외)
			if (i < notes.length - 1) {
				await this.delay(1000);
			}
		}

		if (failed === 0) {
			new Notice(t('notice.batchAllSuccess', { count: success }));
		} else {
			new Notice(t('notice.batchPartial', { success, failed }));
		}
	}

	// 웹뷰에서 노트북 목록 가져오기
	async getNotebooksFromWebview(): Promise<NotebookInfo[]> {
		const view = this.getNotebookLMView();
		if (!view || !view.webview) {
			return [];
		}

		// 먼저 wXbhsf RPC로 노트북 목록 가져오기 시도
		try {
			const rpcResult = await this.getNotebooksViaRPC(view);
			if (rpcResult && rpcResult.length > 0) {
				return rpcResult;
			}
		} catch (error) {
		}

		// RPC 실패 시 DOM 폴백
		try {
			const result = await this.getNotebooksViaDOM(view);
			return result || [];
		} catch (error) {
			console.error('[Star NotebookLM] DOM 노트북 목록도 실패:', error);
			return [];
		}
	}

	// wXbhsf RPC로 노트북 목록 가져오기
	async getNotebooksViaRPC(view: NotebookLMView): Promise<NotebookInfo[]> {
		if (!view.webview) return [];

		const requestId = 'obsidian_list_' + Date.now();

		await view.webview.executeJavaScript(`
			(function() {
				var requestId = "${requestId}";
				window['__obsidian_result_' + requestId] = { pending: true };

				// AT 토큰 추출
				var atToken = null;
				if (window.WIZ_global_data && window.WIZ_global_data.SNlM0e) {
					atToken = window.WIZ_global_data.SNlM0e;
				}
				if (!atToken) {
					var scripts = document.querySelectorAll('script');
					for (var i = 0; i < scripts.length; i++) {
						var text = scripts[i].textContent || '';
						var match = text.match(/"SNlM0e":"([^"]+)"/);
						if (match) { atToken = match[1]; break; }
					}
				}

				if (!atToken) {
					window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'No AT token' };
					return;
				}

				var rpcId = 'wXbhsf';
				var requestPayload = [null, 1, null, [2]];
				var requestBody = [[[rpcId, JSON.stringify(requestPayload), null, "generic"]]];

				var formData = new URLSearchParams();
				formData.append('at', atToken);
				formData.append('f.req', JSON.stringify(requestBody));

				var xhr = new XMLHttpRequest();
				xhr.open('POST', '/_/LabsTailwindUi/data/batchexecute?rpcids=' + rpcId, true);
				xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8');
				xhr.withCredentials = true;

				xhr.onload = function() {
					try {
						var text = xhr.responseText;
						if (xhr.status === 200 && text.includes('wrb.fr')) {
							// batchexecute 응답 파싱
							var notebooks = [];
							var seenIds = new Set();
							var uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
							// ")]}\\n" 접두사 제거 후 파싱
							var lines = text.split(/\\r?\\n/);
							for (var i = 0; i < lines.length; i++) {
								var line = lines[i].trim();
								if (!line) continue;
								try {
									var parsed = JSON.parse(line);
									if (Array.isArray(parsed)) {
										for (var c = 0; c < parsed.length; c++) {
											var chunk = parsed[c];
											if (Array.isArray(chunk) && chunk[0] === 'wrb.fr' && typeof chunk[2] === 'string') {
												var innerData = JSON.parse(chunk[2]);
												// innerData[0]이 노트북 목록 배열
												if (Array.isArray(innerData) && Array.isArray(innerData[0])) {
													innerData[0].forEach(function(nb) {
														if (!Array.isArray(nb)) return;
														var id = null;
														var title = 'Untitled';

														if (typeof nb[2] === 'string' && uuidRe.test(nb[2])) {
															id = nb[2];
															title = (typeof nb[0] === 'string' && nb[0].trim()) ? nb[0].trim() : 'Untitled';
														} else if (typeof nb[0] === 'string' && uuidRe.test(nb[0])) {
															id = nb[0];
															title = (typeof nb[1] === 'string' && nb[1].trim())
																? nb[1].trim()
																: ((typeof nb[2] === 'string' && nb[2].trim()) ? nb[2].trim() : 'Untitled');
														}

														if (id && !seenIds.has(id)) {
															seenIds.add(id);
															notebooks.push({
																id: id,
																title: title,
																url: 'https://notebooklm.google.com/notebook/' + id,
																viewType: 'rpc'
															});
														}
													});
												}
											}
										}
									}
								} catch(e) {}
							}
							window['__obsidian_result_' + requestId] = { success: true, pending: false, notebooks: notebooks };
						} else {
							window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'API error: ' + xhr.status };
						}
					} catch(e) {
						window['__obsidian_result_' + requestId] = { success: false, pending: false, error: e.message };
					}
				};

				xhr.onerror = function() {
					window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'Network error' };
				};

				xhr.send(formData.toString());
			})();
		`);

		// 결과 폴링 (최대 8초)
		let result = null;
		for (let i = 0; i < 16; i++) {
			await new Promise(resolve => setTimeout(resolve, 500));
			result = await view.webview.executeJavaScript(`
				(function() {
					var r = window['__obsidian_result_${requestId}'];
					if (r && !r.pending) {
						delete window['__obsidian_result_${requestId}'];
						return r;
					}
					return null;
				})();
			`);
			if (result) break;
		}

		if (result?.success && result.notebooks) {
			return result.notebooks;
		}
		return [];
	}

	// DOM 스크래핑으로 노트북 목록 가져오기 (폴백)
	async getNotebooksViaDOM(view: NotebookLMView): Promise<NotebookInfo[]> {
		if (!view.webview) return [];

		const result = await view.webview.executeJavaScript(`
			(function() {
				var notebooks = [];
				var seen = new Set();
				function normalizeTitle(str) {
					return (str || '').replace(/\\s+/g, ' ').trim();
				}
				function extractLinkInfo(container) {
					var linkEl = container.querySelector('a[href*="/notebook/"]');
					if (!linkEl && container.closest) {
						linkEl = container.closest('a[href*="/notebook/"]');
					}
					if (!linkEl) return null;
					var href = linkEl.getAttribute('href') || '';
					var match = href.match(/\\/notebook\\/([^/\\?]+)/);
					if (!match) return null;
					return {
						id: match[1],
						url: 'https://notebooklm.google.com/notebook/' + match[1]
					};
				}

				// 방법 1: project-table (모바일/좁은 화면)
				var table = document.querySelector('table.project-table');
				if (table) {
					var rows = table.querySelectorAll('tbody tr, tr');
					rows.forEach(function(row, index) {
						var titleEl = row.querySelector('.project-table-title, [class*="table-title"]');
						if (titleEl) {
							var title = normalizeTitle(titleEl.textContent);
							var linkInfo = extractLinkInfo(row);
							var key = linkInfo ? linkInfo.id : title;
							if (title && !seen.has(key)) {
								seen.add(key);
								notebooks.push({
									id: linkInfo ? linkInfo.id : 'row-' + index,
									title: title,
									url: linkInfo ? linkInfo.url : '',
									viewType: 'table'
								});
							}
						}
					});
				}

				// 방법 2: project-button 요소 (PC 카드 뷰)
				if (notebooks.length === 0) {
					var projectButtons = document.querySelectorAll('project-button.project-button');
					projectButtons.forEach(function(btn, index) {
						var titleEl = btn.querySelector('span.project-button-title, .project-button-title');
						if (titleEl) {
							var title = normalizeTitle(titleEl.textContent);
							var linkInfo = extractLinkInfo(btn);
							var key = linkInfo ? linkInfo.id : title;
							if (title && !seen.has(key) && !title.includes('새 노트') && !title.includes('만들기') && title.toLowerCase() !== 'create new notebook') {
								seen.add(key);
								notebooks.push({
									id: linkInfo ? linkInfo.id : 'projectbtn-' + index,
									title: title,
									url: linkInfo ? linkInfo.url : '',
									viewType: 'projectButton'
								});
							}
						}
					});
				}

				// 방법 3: a[href] 링크
				if (notebooks.length === 0) {
					document.querySelectorAll('a[href*="/notebook/"]').forEach(function(el) {
						var href = el.getAttribute('href') || '';
						var match = href.match(/\\/notebook\\/([^/\\?]+)/);
						if (match && !seen.has(match[1])) {
							seen.add(match[1]);
							var title = normalizeTitle(el.textContent) || 'Untitled notebook';
							if (!title.includes('새 노트') && !title.includes('만들기')) {
								notebooks.push({
									id: match[1], title: title,
									url: 'https://notebooklm.google.com/notebook/' + match[1], viewType: 'link'
								});
							}
						}
					});
				}

				return notebooks;
			})();
		`);
		return result || [];
	}

	// 노트북 선택 모달 표시
	showNotebookModal(note: NoteData, notebooks: NotebookInfo[]) {
		const modal = new NotebookSelectModal(this.app, this, notebooks, note.title, async (selected: NotebookInfo | null) => {
			const view = this.getNotebookLMView();

			if (selected) {
				// 기존 노트북 선택
				new Notice(t('notice.movingToNotebook', { title: selected.title }));

				if (view && view.webview) {
					const notebookId = await this.navigateToNotebook(view, selected);
					await this.addSourceToNotebook(view, note, notebookId || undefined);
				}
			} else {
				// 새 노트북 만들기
				new Notice(t('notice.creatingNotebook'));

				if (view && view.webview) {
					const createdId = await this.createNewNotebookFromHomeAndWait(view);
					await this.addSourceToNotebook(view, note, createdId || undefined);
				}
			}
		});
		modal.open();
	}

	// 새 노트북 생성 후 소스 추가
	async createNewNotebookAndAddSource(view: NotebookLMView, note: NoteData) {
		if (!view.webview) return;

		new Notice(t('notice.creatingNotebookAPI'));

		try {
			// CCqFvf RPC로 새 노트북 생성
			const notebookTitle = note.title || 'Obsidian Notes';
			const encodedTitle = Buffer.from(notebookTitle, 'utf-8').toString('base64');
			const requestId = 'obsidian_create_nb_' + Date.now();

			await view.webview.executeJavaScript(`
				(function() {
					function decodeBase64UTF8(base64) {
						var binary = atob(base64);
						var bytes = new Uint8Array(binary.length);
						for (var i = 0; i < binary.length; i++) {
							bytes[i] = binary.charCodeAt(i);
						}
						return new TextDecoder('utf-8').decode(bytes);
					}

					var requestId = "${requestId}";
					var title = decodeBase64UTF8("${encodedTitle}");
					window['__obsidian_result_' + requestId] = { pending: true };

					// AT 토큰 추출
					var atToken = null;
					if (window.WIZ_global_data && window.WIZ_global_data.SNlM0e) {
						atToken = window.WIZ_global_data.SNlM0e;
					}
					if (!atToken) {
						var scripts = document.querySelectorAll('script');
						for (var i = 0; i < scripts.length; i++) {
							var text = scripts[i].textContent || '';
							var match = text.match(/"SNlM0e":"([^"]+)"/);
							if (match) { atToken = match[1]; break; }
						}
					}

					if (!atToken) {
						window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'No AT token' };
						return;
					}

					var rpcId = 'CCqFvf';
					var requestPayload = [title, null, null, [2], [1]];
					var requestBody = [[[rpcId, JSON.stringify(requestPayload), null, "generic"]]];

					var formData = new URLSearchParams();
					formData.append('at', atToken);
					formData.append('f.req', JSON.stringify(requestBody));

					var xhr = new XMLHttpRequest();
					xhr.open('POST', '/_/LabsTailwindUi/data/batchexecute?rpcids=' + rpcId, true);
					xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8');
					xhr.withCredentials = true;

					xhr.onload = function() {
						try {
							var text = xhr.responseText;
							if (xhr.status === 200 && text.includes('wrb.fr')) {
								// 응답에서 새 노트북 ID 추출
								var notebookId = null;
								var uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
								var lines = text.split(/\\r?\\n/);
								for (var i = 0; i < lines.length; i++) {
									var line = lines[i].trim();
									if (!line) continue;
									try {
										var parsed = JSON.parse(line);
										if (Array.isArray(parsed)) {
											for (var c = 0; c < parsed.length; c++) {
												var chunk = parsed[c];
												if (Array.isArray(chunk) && chunk[0] === 'wrb.fr' && typeof chunk[2] === 'string') {
													var innerData = JSON.parse(chunk[2]);
													if (Array.isArray(innerData)) {
														if (typeof innerData[2] === 'string' && uuidRe.test(innerData[2])) {
															notebookId = innerData[2];
														} else if (typeof innerData[0] === 'string' && uuidRe.test(innerData[0])) {
															notebookId = innerData[0];
														}
													}
												}
											}
										}
									} catch(e) {}
								}
								window['__obsidian_result_' + requestId] = { success: true, pending: false, notebookId: notebookId };
							} else {
								window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'API error: ' + xhr.status };
							}
						} catch(e) {
							window['__obsidian_result_' + requestId] = { success: false, pending: false, error: e.message };
						}
					};

					xhr.onerror = function() {
						window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'Network error' };
					};

					xhr.send(formData.toString());
				})();
			`);

			// 결과 폴링 (최대 10초)
			let result = null;
			for (let i = 0; i < 20; i++) {
				await new Promise(resolve => setTimeout(resolve, 500));
				result = await view.webview.executeJavaScript(`
					(function() {
						var r = window['__obsidian_result_${requestId}'];
						if (r && !r.pending) {
							delete window['__obsidian_result_${requestId}'];
							return r;
						}
						return null;
					})();
				`);
				if (result) break;
			}

			if (result?.success && result.notebookId) {
				new Notice(t('notice.notebookCreated', { title: notebookTitle }));
				// 새 노트북으로 이동 후 소스 추가
				view.webview.loadURL('https://notebooklm.google.com/notebook/' + result.notebookId);
				await this.waitForNotebookNavigation(view, result.notebookId, 10000);
				await this.addSourceToNotebook(view, note, result.notebookId);
			} else {
				// RPC 실패 시 DOM 폴백
				await this.createNewNotebookViaDOM(view, note);
			}

		} catch (error) {
			console.error('[Star NotebookLM] Create notebook failed:', error);
			await this.createNewNotebookViaDOM(view, note);
		}
	}

	// DOM 방식 노트북 생성 (폴백)
	async createNewNotebookViaDOM(view: NotebookLMView, note: NoteData) {
		if (!view.webview) return;

		try {
			await view.webview.executeJavaScript(`
				(function() {
					var allButtons = document.querySelectorAll('button');
					for (var i = 0; i < allButtons.length; i++) {
						var text = allButtons[i].textContent.toLowerCase();
						if (text.includes('만들기') || text.includes('create') || text.includes('new')) {
							allButtons[i].click();
							return { success: true };
						}
					}
					return { success: false, error: 'Create button not found' };
				})();
			`);

			new Notice(t('notice.waitingNotebook'));
			setTimeout(() => {
				this.addSourceToNotebook(view, note);
			}, 4000);

		} catch (error) {
			console.error('[Star NotebookLM] DOM Create notebook failed:', error);
			new Notice(t('notice.notebookCreateFailed'));
			this.addToQueue(note);
		}
	}

	// 노트북에 소스 추가 (완전 자동화)
	async addSourceToNotebook(view: NotebookLMView, note: NoteData, targetNotebookId?: string) {
		if (!view.webview) return;

		// 설정에 따라 방식 선택
		if (this.settings.sourceAddMethod === 'api') {
			await this.addSourceViaAPI(view, note, targetNotebookId);
			return;
		}

		// DOM 조작 방식 (기본)
		await this.addSourceViaDOM(view, note);
	}

	// API 직접 호출 방식으로 소스 추가
	// izAoDd RPC로 텍스트/URL 모두 지원!
	async addSourceViaAPI(view: NotebookLMView, note: NoteData, targetNotebookId?: string) {
		if (!view.webview) return;

		// share_link가 있으면 URL 소스로 추가
		if (note.shareLink) {
			await this.addUrlSourceViaAPI(view, note, targetNotebookId);
			return;
		}

		// 텍스트 소스 API로 추가
		await this.addTextSourceViaAPI(view, note, targetNotebookId);
	}

	private async getPageNotebookAndToken(view: NotebookLMView): Promise<{ notebookId: string | null; atToken: string | null }> {
		if (!view.webview) return { notebookId: null, atToken: null };
		return await view.webview.executeJavaScript(`
			(function() {
				const match = window.location.pathname.match(/\\/notebook\\/([^/]+)/);
				const notebookId = match ? match[1] : null;

				let atToken = null;
				if (window.WIZ_global_data && window.WIZ_global_data.SNlM0e) {
					atToken = window.WIZ_global_data.SNlM0e;
				}
				if (!atToken) {
					const scripts = document.querySelectorAll('script');
					for (const script of scripts) {
						const text = script.textContent || '';
						const tokenMatch = text.match(/"SNlM0e":"([^"]+)"/);
						if (tokenMatch) {
							atToken = tokenMatch[1];
							break;
						}
					}
				}

				return { notebookId, atToken };
			})();
		`);
	}

	// 텍스트 소스 API 추가 (izAoDd RPC) - nlm-py에서 검증된 페이로드
	async addTextSourceViaAPI(view: NotebookLMView, note: NoteData, targetNotebookId?: string) {
		if (!view.webview) return;

		const title = note.title;
		const content = note.content;
		new Notice(t('notice.addingTextSource', { title }));

		try {
			// Step 1: 노트북 ID와 at 토큰 추출
			const pageInfo = await this.getPageNotebookAndToken(view);
			const resolvedNotebookId = (this.isRealNotebookId(targetNotebookId) ? targetNotebookId : null) || pageInfo.notebookId;

			if (!resolvedNotebookId) {
				new Notice(t('notice.selectNotebookFirst'));
				return;
			}

			if (!pageInfo.atToken) {
				new Notice(t('notice.noAuthToken'));
				await this.addSourceViaDOM(view, note);
				return;
			}

			// Step 2: izAoDd RPC로 텍스트 소스 추가
			// 변수를 안전하게 전달하기 위해 Base64 인코딩 사용
			const encodedTitle = Buffer.from(title, 'utf-8').toString('base64');
			const encodedContent = Buffer.from(content, 'utf-8').toString('base64');
			const requestId = 'obsidian_api_' + Date.now();

			// API 호출 시작 (결과는 window 객체에 저장)
			await view.webview.executeJavaScript(`
				(function() {
					// UTF-8 Base64 디코딩 함수
					function decodeBase64UTF8(base64) {
						var binary = atob(base64);
						var bytes = new Uint8Array(binary.length);
						for (var i = 0; i < binary.length; i++) {
							bytes[i] = binary.charCodeAt(i);
						}
						return new TextDecoder('utf-8').decode(bytes);
					}

					var notebookId = ${JSON.stringify(resolvedNotebookId)};
					var atToken = ${JSON.stringify(pageInfo.atToken)};
					var title = decodeBase64UTF8("${encodedTitle}");
					var content = decodeBase64UTF8("${encodedContent}");
					var requestId = "${requestId}";

					window['__obsidian_result_' + requestId] = { pending: true };

					var rpcId = 'izAoDd';

					// nlm-py v0.3.4 검증 텍스트 소스 페이로드
					var requestPayload = [
						[
							[
								null,
								[title, content],
								null,
								null,
								null,
								null,
								null,
								null
							]
						],
						notebookId,
						[2],
						null,
						null
					];

					var requestBody = [[[rpcId, JSON.stringify(requestPayload), null, "generic"]]];

					var formData = new URLSearchParams();
					formData.append('at', atToken);
					formData.append('f.req', JSON.stringify(requestBody));

					var xhr = new XMLHttpRequest();
					xhr.open('POST', '/_/LabsTailwindUi/data/batchexecute?rpcids=' + rpcId, true);
					xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8');
					xhr.withCredentials = true;

					xhr.onload = function() {
						var text = xhr.responseText;
						if (xhr.status === 200 && text.includes('wrb.fr')) {
							window['__obsidian_result_' + requestId] = { success: true, pending: false };
						} else {
							window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'API error: ' + xhr.status };
						}
					};

					xhr.onerror = function() {
						window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'Network error' };
					};

					xhr.send(formData.toString());
				})();
			`);

			// 결과 폴링 (최대 10초)
			let result = null;
			for (let i = 0; i < 20; i++) {
				await new Promise(resolve => setTimeout(resolve, 500));
				result = await view.webview.executeJavaScript(`
					(function() {
						var r = window['__obsidian_result_${requestId}'];
						if (r && !r.pending) {
							delete window['__obsidian_result_${requestId}'];
							return r;
						}
						return null;
					})();
				`);
				if (result) break;
			}


			if (result?.success) {
				new Notice(t('notice.textSourceAdded', { title }));
			} else {
				new Notice(t('notice.apiFailed'));
				await this.addSourceViaDOM(view, note);
			}

		} catch (error) {
			console.error('[Star NotebookLM] Text API failed:', error);
			new Notice(t('notice.apiFailed'));
			await this.addSourceViaDOM(view, note);
		}
	}

	// URL 소스 API 추가 (izAoDd RPC) - 테스트로 검증됨
	async addUrlSourceViaAPI(view: NotebookLMView, note: NoteData, targetNotebookId?: string) {
		if (!view.webview || !note.shareLink) return;

		new Notice(t('notice.addingUrlSource', { title: note.title }));

		try {
			// Step 1: 노트북 ID와 at 토큰 추출
			const pageInfo = await this.getPageNotebookAndToken(view);
			const resolvedNotebookId = (this.isRealNotebookId(targetNotebookId) ? targetNotebookId : null) || pageInfo.notebookId;

			if (!resolvedNotebookId) {
				new Notice(t('notice.selectNotebookFirst'));
				return;
			}

			if (!pageInfo.atToken) {
				new Notice(t('notice.noAuthToken'));
				await this.addLinkSourceToNotebook(view, note);
				return;
			}

			// Step 2: izAoDd RPC로 URL 소스 추가
			const shareLink = note.shareLink;
			const requestId = 'obsidian_url_api_' + Date.now();

			// API 호출 시작 (결과는 window 객체에 저장)
			await view.webview.executeJavaScript(`
				(function() {
					var notebookId = ${JSON.stringify(resolvedNotebookId)};
					var atToken = ${JSON.stringify(pageInfo.atToken)};
					var url = ${JSON.stringify(shareLink)};
					var requestId = "${requestId}";

					window['__obsidian_result_' + requestId] = { pending: true };

					var rpcId = 'izAoDd';
					var requestPayload = [
						[[null, null, [url], null, null, null, null, null, null, null, 1]],
						notebookId,
						[2],
						[1, null, null, null, null, null, null, null, null, null, [1]]
					];
					var requestBody = [[[rpcId, JSON.stringify(requestPayload), null, "generic"]]];

					var formData = new URLSearchParams();
					formData.append('at', atToken);
					formData.append('f.req', JSON.stringify(requestBody));

					var xhr = new XMLHttpRequest();
					xhr.open('POST', '/_/LabsTailwindUi/data/batchexecute?rpcids=' + rpcId, true);
					xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8');
					xhr.withCredentials = true;

					xhr.onload = function() {
						var text = xhr.responseText;
						if (xhr.status === 200 && text.includes('wrb.fr')) {
							window['__obsidian_result_' + requestId] = { success: true, pending: false };
						} else {
							window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'API error: ' + xhr.status };
						}
					};

					xhr.onerror = function() {
						window['__obsidian_result_' + requestId] = { success: false, pending: false, error: 'Network error' };
					};

					xhr.send(formData.toString());
				})();
			`);

			// 결과 폴링 (최대 10초)
			let result = null;
			for (let i = 0; i < 20; i++) {
				await new Promise(resolve => setTimeout(resolve, 500));
				result = await view.webview.executeJavaScript(`
					(function() {
						var r = window['__obsidian_result_${requestId}'];
						if (r && !r.pending) {
							delete window['__obsidian_result_${requestId}'];
							return r;
						}
						return null;
					})();
				`);
				if (result) break;
			}


			if (result?.success) {
				new Notice(t('notice.urlSourceAdded', { title: note.title }));
			} else {
				new Notice(t('notice.apiFailed'));
				await this.addLinkSourceToNotebook(view, note);
			}

		} catch (error) {
			console.error('[Star NotebookLM] URL API failed:', error);
			new Notice(t('notice.apiFailed'));
			await this.addLinkSourceToNotebook(view, note);
		}
	}

	// DOM 조작 방식으로 소스 추가
	async addSourceViaDOM(view: NotebookLMView, note: NoteData) {
		if (!view.webview) return;

		const content = '# ' + note.title + '\n\n' + note.content;
		new Notice(t('notice.addingDomSource', { title: note.title }));

		try {
			// Step 0: 모바일 뷰인 경우 "출처" 탭으로 전환
			await view.webview.executeJavaScript(`
				(function() {
					// 탭 버튼 찾기 (출처, Sources, 소스)
					const tabs = document.querySelectorAll('[role="tab"], button[class*="tab"], mat-tab-header button, .mat-mdc-tab');
					for (const tab of tabs) {
						const text = (tab.textContent || '').trim().toLowerCase();
						if (text.includes('출처') || text.includes('sources') || text.includes('소스')) {
							tab.click();
							return { success: true, tab: text };
						}
					}

					// 네비게이션 바에서 찾기
					const navItems = document.querySelectorAll('nav button, nav a, [class*="nav"] button');
					for (const item of navItems) {
						const text = (item.textContent || '').trim().toLowerCase();
						if (text.includes('출처') || text.includes('sources') || text.includes('소스')) {
							item.click();
							return { success: true, nav: text };
						}
					}

					// bottom-nav나 tab-bar 형태일 수 있음
					const bottomNav = document.querySelectorAll('[class*="bottom-nav"] *, [class*="tab-bar"] *');
					for (const item of bottomNav) {
						const text = (item.textContent || '').trim().toLowerCase();
						if (text.includes('출처') || text.includes('sources')) {
							item.click();
							return { success: true, bottomNav: text };
						}
					}

					return { success: false, error: 'Sources tab not found (might be desktop view)' };
				})();
			`);

			// 탭 전환 후 잠시 대기
			await this.delay(800);

			// Step 1: 소스 추가 버튼 클릭
			const step1 = await view.webview.executeJavaScript(`
				(function() {
					// 여러 셀렉터 시도
					const selectors = [
						'button.add-source-button',
						'button[aria-label="출처 추가"]',
						'button[aria-label="업로드 소스 대화상자 열기"]',
						'button.upload-button',
						'button.upload-icon-button'
					];

					for (const sel of selectors) {
						const btn = document.querySelector(sel);
						if (btn && !btn.disabled) {
							btn.click();
							return { success: true, selector: sel };
						}
					}

					// 텍스트로 찾기
					const buttons = document.querySelectorAll('button');
					for (const btn of buttons) {
						const text = (btn.textContent || '').trim();
						if (text.includes('소스 추가') || text.includes('소스 업로드') ||
							text === 'upload' || text.includes('Add source')) {
							btn.click();
							return { success: true, text: text };
						}
					}

					return { success: false, error: 'Source add button not found' };
				})();
			`);

			// Step 2: 소스 업로드 모달에서 스크롤 후 "복사된 텍스트" 옵션 찾아 클릭
			await this.delay(1500);

			// 모달 내부 스크롤 - 여러 방법 시도
			await view.webview.executeJavaScript(`
				(function() {
					// mat-bottom-sheet-container 내부의 스크롤 가능 영역 찾기
					const bottomSheet = document.querySelector('mat-bottom-sheet-container');
					if (bottomSheet) {
						// bottom-sheet 자체를 스크롤
						bottomSheet.scrollTop = bottomSheet.scrollHeight;
					}

					// upload-dialog-panel 내부 스크롤
					const panel = document.querySelector('.upload-dialog-panel');
					if (panel) {
						panel.scrollTop = panel.scrollHeight;
						// 패널 내부의 모든 오버플로우 가능 요소 찾기
						const scrollables = panel.querySelectorAll('*');
						for (const el of scrollables) {
							const style = window.getComputedStyle(el);
							if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
								el.scrollTop = el.scrollHeight;
							}
						}
					}

					// cdk-overlay-pane 스크롤
					const overlay = document.querySelector('.cdk-overlay-pane');
					if (overlay) {
						overlay.scrollTop = overlay.scrollHeight;
					}
				})();
			`);

			await this.delay(500);

			// "텍스트 붙여넣기" 요소를 찾아서 scrollIntoView
			await view.webview.executeJavaScript(`
				(function() {
					const allElements = document.querySelectorAll('*');
					for (const el of allElements) {
						const text = (el.textContent || '').trim();
						if (text === '텍스트 붙여넣기' || text === 'Paste text') {
							el.scrollIntoView({ behavior: 'smooth', block: 'center' });
							return;
						}
					}
					// 못 찾으면 "복사된 텍스트"로 시도
					for (const el of allElements) {
						const text = (el.textContent || '').trim();
						if (text === '복사된 텍스트' || text === 'Copied text') {
							el.scrollIntoView({ behavior: 'smooth', block: 'center' });
							return;
						}
					}
				})();
			`);

			await this.delay(800);

			const step2 = await view.webview.executeJavaScript(`
				(function() {
					// "복사된 텍스트" 직접 클릭 시도
					const allElements = document.querySelectorAll('*');
					for (const el of allElements) {
						const text = (el.textContent || '').trim();
						// 정확히 "복사된 텍스트" 매칭
						if (text === '복사된 텍스트' || text === 'Copied text') {
							el.click();
							return { success: true, clicked: text };
						}
					}

					// "텍스트 붙여넣기" 섹션 클릭 (확장 필요할 수 있음)
					for (const el of allElements) {
						const text = (el.textContent || '').trim();
						if (text === '텍스트 붙여넣기' || text === 'Paste text') {
							el.click();
							return { success: true, clicked: text, needsSecondClick: true };
						}
					}

					return { success: false, error: 'Text paste option not found in DOM' };
				})();
			`);

			// Step 2.5: "텍스트 붙여넣기" 클릭 후 "복사된 텍스트" 클릭 필요
			if (step2?.needsSecondClick) {
				await this.delay(800);
				await view.webview.executeJavaScript(`
					(function() {
						const modal = document.querySelector('.upload-dialog-panel, mat-bottom-sheet-container, [role="dialog"]');
						if (!modal) return { success: false };
						const allElements = modal.querySelectorAll('*');
						for (const el of allElements) {
							const text = (el.textContent || '').trim();
							if (text === '복사된 텍스트' || text === 'Copied text') {
								el.click();
								return { success: true };
							}
						}
						return { success: false };
					})();
				`);
			}

			// Step 3: 텍스트 입력 (textarea.text-area)
			await this.delay(1500);

			const step3 = await view.webview.executeJavaScript(`
				(function() {
					const content = ${JSON.stringify(content)};

					// 정확한 셀렉터: textarea.text-area
					let textarea = document.querySelector('textarea.text-area');

					// 없으면 다이얼로그 내 textarea 찾기
					if (!textarea) {
						const modal = document.querySelector('.upload-dialog-panel, [role="dialog"], mat-dialog-container');
						if (modal) {
							textarea = modal.querySelector('textarea');
						}
					}

					if (textarea && textarea.offsetParent !== null) {
						textarea.focus();
						textarea.value = content;
						// Angular/React 등에서 값 변경 감지를 위해 여러 이벤트 발생
						textarea.dispatchEvent(new Event('input', { bubbles: true }));
						textarea.dispatchEvent(new Event('change', { bubbles: true }));
						textarea.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
						return { success: true };
					}

					return { success: false, error: 'textarea.text-area not found or not visible' };
				})();
			`);

			// Step 4: 삽입 버튼 클릭
			await this.delay(800);

			const step4 = await view.webview.executeJavaScript(`
				(function() {
					const buttons = document.querySelectorAll('button');
					for (const btn of buttons) {
						const text = (btn.textContent || '').trim();
						if (text === '삽입' || text === 'Insert') {
							// 버튼이 활성화될 때까지 대기
							if (!btn.disabled) {
								btn.click();
								return { success: true };
							} else {
								return { success: false, error: '삽입 button is disabled' };
							}
						}
					}
					return { success: false, error: '삽입 button not found' };
				})();
			`);

			if (step3?.success && step4?.success) {
				new Notice(t('notice.sourceAdded', { title: note.title }), 5000);
			} else if (step3?.success) {
				new Notice(t('notice.manualInsert'), 5000);
			} else {
				// 자동화 실패 시 클립보드로 폴백
				await navigator.clipboard.writeText(content);
				new Notice(t('notice.clipboardFallback'), 8000);
			}

		} catch (error) {
			console.error('[Star NotebookLM] Auto add source failed:', error);
			try {
				await navigator.clipboard.writeText(content);
				new Notice(t('notice.clipboardCopied', { title: note.title }), 8000);
			} catch (e) {
				new Notice(t('notice.sourceAddFailed'), 5000);
			}
		}
	}

	// 링크 소스 추가 (share_link가 있는 노트용)
	async addLinkSourceToNotebook(view: NotebookLMView, note: NoteData) {
		if (!view.webview || !note.shareLink) return;

		try {
			// Step 0: 모바일 뷰인 경우 "출처" 탭으로 전환
			await view.webview.executeJavaScript(`
				(function() {
					const tabs = document.querySelectorAll('[role="tab"], button[class*="tab"], .mat-mdc-tab');
					for (const tab of tabs) {
						const text = (tab.textContent || '').trim().toLowerCase();
						if (text.includes('출처') || text.includes('sources') || text.includes('소스')) {
							tab.click();
							return { success: true, tab: text };
						}
					}
					return { success: false };
				})();
			`);
			await this.delay(800);

			// Step 1: 소스 추가 버튼 클릭
			const step1 = await view.webview.executeJavaScript(`
				(function() {
					const selectors = [
						'button[aria-label="출처 추가"]',
						'button[aria-label="소스 추가"]',
						'button.add-source-button',
						'button[aria-label="업로드 소스 대화상자 열기"]'
					];
					for (const sel of selectors) {
						const btn = document.querySelector(sel);
						if (btn && !btn.disabled) {
							btn.click();
							return { success: true, selector: sel };
						}
					}
					// 텍스트로 찾기
					const buttons = document.querySelectorAll('button');
					for (const btn of buttons) {
						const text = (btn.textContent || '').trim();
						if (text.includes('소스 추가') || text.includes('소스 업로드')) {
							btn.click();
							return { success: true, text: text };
						}
					}
					return { success: false, error: 'Source add button not found' };
				})();
			`);

			await this.delay(1500);

			// Step 2: "링크" 섹션 클릭
			await view.webview.executeJavaScript(`
				(function() {
					const m = document.querySelector('mat-bottom-sheet-container, .upload-dialog-panel');
					if (m) m.scrollTop = m.scrollHeight;
					for (const el of document.querySelectorAll('*')) {
						const text = (el.textContent || '').trim();
						if (text === '링크' || text === '웹사이트') {
							el.scrollIntoView({ block: 'center' });
							break;
						}
					}
				})();
			`);
			await this.delay(500);

			const step2 = await view.webview.executeJavaScript(`
				(function() {
					for (const el of document.querySelectorAll('*')) {
						const text = (el.textContent || '').trim();
						if (text === '링크') {
							el.click();
							return { success: true, tag: el.tagName };
						}
					}
					return { success: false, error: '링크 option not found' };
				})();
			`);

			await this.delay(1000);

			// Step 3: "웹사이트" 클릭
			const step3 = await view.webview.executeJavaScript(`
				(function() {
					for (const el of document.querySelectorAll('span, div, button, a')) {
						const text = (el.textContent || '').trim();
						if (text === '웹사이트' || text === 'Website') {
							el.click();
							return { success: true, tag: el.tagName };
						}
					}
					return { success: false, error: '웹사이트 option not found' };
				})();
			`);

			await this.delay(2000);

			// Step 4: URL textarea 찾아서 입력
			const shareLink = note.shareLink;
			const step4 = await view.webview.executeJavaScript(`
				(function() {
					const url = ${JSON.stringify(shareLink)};

					// textarea 찾기 (웹사이트 URL 다이얼로그)
					const dialogs = document.querySelectorAll('mat-dialog-container, [role="dialog"], .cdk-overlay-pane');
					for (const dialog of dialogs) {
						const text = (dialog.textContent || '');
						if (text.includes('웹사이트 URL') || text.includes('URL 붙여넣기')) {
							const ta = dialog.querySelector('textarea');
							if (ta && ta.offsetParent !== null) {
								ta.focus();
								ta.value = url;
								ta.dispatchEvent(new Event('input', { bubbles: true }));
								ta.dispatchEvent(new Event('change', { bubbles: true }));
								return { success: true, method: 'dialog textarea' };
							}
						}
					}

					// placeholder로 찾기
					const textareas = document.querySelectorAll('textarea');
					for (const ta of textareas) {
						const placeholder = (ta.placeholder || '').toLowerCase();
						if (placeholder.includes('url') || placeholder.includes('붙여넣기')) {
							if (ta.offsetParent !== null) {
								ta.focus();
								ta.value = url;
								ta.dispatchEvent(new Event('input', { bubbles: true }));
								ta.dispatchEvent(new Event('change', { bubbles: true }));
								return { success: true, method: 'placeholder textarea' };
							}
						}
					}

					// 아무 visible textarea
					for (const ta of textareas) {
						if (ta.offsetParent !== null) {
							ta.focus();
							ta.value = url;
							ta.dispatchEvent(new Event('input', { bubbles: true }));
							ta.dispatchEvent(new Event('change', { bubbles: true }));
							return { success: true, method: 'any visible textarea' };
						}
					}

					return { success: false, error: 'URL textarea not found' };
				})();
			`);

			await this.delay(1000);

			// Step 5: "삽입" 버튼 클릭
			const step5 = await view.webview.executeJavaScript(`
				(function() {
					const buttons = document.querySelectorAll('button');
					for (const btn of buttons) {
						const text = (btn.textContent || '').trim();
						if (text === '삽입' || text === 'Insert') {
							if (!btn.disabled) {
								btn.click();
								return { success: true };
							} else {
								return { success: false, error: '삽입 button is disabled' };
							}
						}
					}
					return { success: false, error: '삽입 button not found' };
				})();
			`);

			if (step4?.success && step5?.success) {
				new Notice(t('notice.linkSourceAdded', { title: note.title, link: note.shareLink! }), 5000);
			} else if (step4?.success) {
				new Notice(t('notice.manualUrlInsert'), 5000);
			} else {
				await navigator.clipboard.writeText(note.shareLink);
				new Notice(t('notice.urlClipboardFallback', { link: note.shareLink! }), 8000);
			}

		} catch (error) {
			console.error('[Star NotebookLM] Link source add failed:', error);
			try {
				await navigator.clipboard.writeText(note.shareLink!);
				new Notice(t('notice.urlClipboardCopied', { title: note.title }), 8000);
			} catch (e) {
				new Notice(t('notice.linkAddFailed'), 5000);
			}
		}
	}

	private delay(ms: number): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, ms));
	}

	// 디버그: 웹뷰 DOM 정보 수집
	async debugWebviewDOM() {
		const view = this.getNotebookLMView();
		if (!view || !view.webview) {
			new Notice(t('notice.webviewNotOpen'));
			return;
		}

		new Notice(t('notice.collectingDom'));

		try {
			const domInfo = await view.webview.executeJavaScript(`
				(function() {
					const info = {
						url: window.location.href,
						title: document.title,
						buttons: [],
						clickableElements: [],
						textInputs: [],
						dialogs: [],
						notebookLinks: []
					};

					// 모든 버튼 정보
					document.querySelectorAll('button').forEach((btn, i) => {
						info.buttons.push({
							index: i,
							text: (btn.textContent || '').trim().substring(0, 50),
							ariaLabel: btn.getAttribute('aria-label'),
							className: btn.className.substring(0, 100),
							disabled: btn.disabled,
							visible: btn.offsetParent !== null
						});
					});

					// role="button" 요소들
					document.querySelectorAll('[role="button"]').forEach((el, i) => {
						info.clickableElements.push({
							index: i,
							tagName: el.tagName,
							text: (el.textContent || '').trim().substring(0, 50),
							ariaLabel: el.getAttribute('aria-label'),
							className: el.className.substring(0, 100)
						});
					});

					// 텍스트 입력 필드
					document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"]').forEach((el, i) => {
						info.textInputs.push({
							index: i,
							tagName: el.tagName,
							placeholder: el.getAttribute('placeholder'),
							className: el.className.substring(0, 100),
							visible: el.offsetParent !== null
						});
					});

					// 다이얼로그/모달
					document.querySelectorAll('[role="dialog"], [role="modal"], [class*="dialog"], [class*="modal"]').forEach((el, i) => {
						info.dialogs.push({
							index: i,
							tagName: el.tagName,
							role: el.getAttribute('role'),
							className: el.className.substring(0, 100),
							visible: el.offsetParent !== null,
							innerText: (el.textContent || '').trim().substring(0, 200)
						});
					});

					// 노트북 링크 정보 수집 (a 태그)
					document.querySelectorAll('a[href*="/notebook/"]').forEach((el, i) => {
						const href = el.getAttribute('href') || '';
						const parent = el.closest('[class*="card"], [class*="item"], [class*="project"]');
						let title = '';
						if (parent) {
							const titleEl = parent.querySelector('[class*="title"], [class*="name"], h1, h2, h3');
							if (titleEl) title = titleEl.textContent.trim();
						}
						if (!title) title = el.textContent.trim();

						info.notebookLinks.push({
							index: i,
							href: href,
							title: title.substring(0, 100),
							parentClass: parent ? parent.className.substring(0, 100) : null,
							type: 'a-tag'
						});
					});

					// 프로젝트/노트북 카드 요소 수집
					info.projectCards = [];
					document.querySelectorAll('[class*="project-card"], [class*="notebook"], mat-card, [class*="card"]').forEach((el, i) => {
						const text = (el.textContent || '').trim().substring(0, 100);
						const link = el.querySelector('a');
						info.projectCards.push({
							index: i,
							tagName: el.tagName,
							className: el.className.substring(0, 150),
							text: text,
							hasLink: !!link,
							linkHref: link ? link.getAttribute('href') : null
						});
					});

					// 클릭 가능한 project 관련 요소
					info.projectItems = [];
					document.querySelectorAll('[class*="project"]').forEach((el, i) => {
						if (i < 30) { // 처음 30개만
							info.projectItems.push({
								index: i,
								tagName: el.tagName,
								className: el.className.substring(0, 150),
								text: (el.textContent || '').trim().substring(0, 80)
							});
						}
					});

					return info;
				})();
			`);

			// 결과를 파일로 저장
			const debugContent = JSON.stringify(domInfo, null, 2);
			const debugPath = 'notebooklm-debug.json';

			await this.app.vault.adapter.write(debugPath, debugContent);
			new Notice(t('notice.domSaved', { path: debugPath, buttons: domInfo.buttons.length, links: domInfo.notebookLinks.length, inputs: domInfo.textInputs.length, dialogs: domInfo.dialogs.length }), 8000);


		} catch (error) {
			console.error('[Star NotebookLM] Debug failed:', error);
			new Notice(t('notice.domFailed', { error: error.message }));
		}
	}

	async sendTextToQueue(text: string, title: string) {
		const note: NoteData = {
			title: title,
			content: text,
			path: ''
		};

		const notebooks = await this.prepareAndFetchNotebooks(t('notice.fetchingNotebooks'));
		this.showNotebookModal(note, notebooks);
	}

	addToQueue(note: NoteData) {
		const id = `note-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
		this.noteQueue.set(id, {
			id,
			note,
			timestamp: Date.now(),
			status: 'pending'
		});
		this.updateStatusBar();
	}
}

// NotebookLM 웹뷰 클래스
class NotebookLMView extends ItemView {
	plugin: StarNotebookLMPlugin;
	webviewEl: HTMLElement;
	webview: any; // Electron webview
	isDomReady: boolean = false;

	constructor(leaf: WorkspaceLeaf, plugin: StarNotebookLMPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return NOTEBOOKLM_VIEW_TYPE;
	}

	getDisplayText(): string {
		return t('view.displayText');
	}

	getIcon(): string {
		return 'book-open';
	}

	async onOpen() {
		const container = this.containerEl.children[1];
		container.empty();
		container.addClass('notebooklm-view-container');

		// 상단 툴바
		const toolbar = container.createDiv('notebooklm-toolbar');

		// 새로고침 버튼
		const refreshBtn = toolbar.createEl('button', { text: t('view.refresh') });
		refreshBtn.onclick = () => this.refresh();

		// 노트북 목록 버튼
		const listBtn = toolbar.createEl('button', { text: t('view.notebookList') });
		listBtn.onclick = () => this.goToNotebookList();

		// 상태 표시
		this.webviewEl = container.createDiv('notebooklm-webview-container');

		// Electron webview 생성
		const webviewHtml = `<webview
			id="notebooklm-webview"
			class="notebooklm-webview"
			src="https://notebooklm.google.com"
			style="width: 100%; height: 100%;"
			allowpopups
			partition="persist:notebooklm"
		></webview>`;

		this.webviewEl.innerHTML = webviewHtml;
		this.webview = this.webviewEl.querySelector('webview');

		// webview 이벤트 리스너
		this.isDomReady = false;
		if (this.webview) {
			this.webview.addEventListener('dom-ready', () => {
				this.isDomReady = true;
				this.injectScript();
			});

			this.webview.addEventListener('ipc-message', (event: any) => {
				this.handleWebviewMessage(event);
			});

			this.webview.addEventListener('did-navigate', (event: any) => {
			});
		}
	}

	async waitForDomReady(timeoutMs: number = 8000): Promise<boolean> {
		if (!this.webview) return false;
		if (this.isDomReady) return true;

		return new Promise((resolve) => {
			let settled = false;
			const onReady = () => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				this.webview.removeEventListener('dom-ready', onReady);
				resolve(true);
			};
			const timer = setTimeout(() => {
				if (settled) return;
				settled = true;
				this.webview.removeEventListener('dom-ready', onReady);
				resolve(this.isDomReady);
			}, timeoutMs);

			this.webview.addEventListener('dom-ready', onReady);
		});
	}

	async onClose() {
		this.isDomReady = false;
	}

	refresh() {
		if (this.webview) {
			this.webview.reload();
		}
	}

	goToNotebookList() {
		if (this.webview) {
			this.webview.loadURL('https://notebooklm.google.com');
		}
	}

	// 웹뷰에 스크립트 삽입
	async injectScript() {
		if (!this.webview) return;

		const script = `
			(function() {
				if (window.__obsidianBridgeInjected) return;
				window.__obsidianBridgeInjected = true;


				// 페이지 상태 분석
				function analyzePageState() {
					const path = window.location.pathname;
					const state = {
						path: path,
						isNotebookList: path === '/' || path === '',
						isInsideNotebook: path.includes('/notebook/'),
						notebookId: null,
						notebookTitle: null
					};

					if (state.isInsideNotebook) {
						const match = path.match(/\\/notebook\\/([^/]+)/);
						if (match) state.notebookId = match[1];

						// 노트북 제목 찾기
						const titleEl = document.querySelector('h1, [class*="title"]');
						if (titleEl) state.notebookTitle = titleEl.textContent.trim();
					}

					return state;
				}

				// 노트북 목록 가져오기
				function getNotebookList() {
					const notebooks = [];
					// NotebookLM의 노트북 카드/링크 찾기
					document.querySelectorAll('a[href*="/notebook/"]').forEach(el => {
						const href = el.getAttribute('href');
						const match = href.match(/\\/notebook\\/([^/]+)/);
						if (match) {
							notebooks.push({
								id: match[1],
								title: el.textContent.trim() || 'Untitled',
								url: href
							});
						}
					});
					return notebooks;
				}

				// 소스 추가 함수
				async function addSource(content, title) {

					// "Add source" 버튼 찾기
					const addBtnSelectors = [
						'button[aria-label*="Add"]',
						'button[aria-label*="source"]',
						'[class*="add-source"]',
						'button:has(span:contains("Add"))'
					];

					let addBtn = null;
					for (const sel of addBtnSelectors) {
						try {
							addBtn = document.querySelector(sel);
							if (addBtn) break;
						} catch(e) {}
					}

					if (addBtn) {
						addBtn.click();
						await new Promise(r => setTimeout(r, 500));
					}

					// "Copied text" 옵션 찾기
					const textOptionSelectors = [
						'[role="menuitem"]',
						'button',
						'div[class*="option"]'
					];

					for (const sel of textOptionSelectors) {
						const els = document.querySelectorAll(sel);
						for (const el of els) {
							if (el.textContent.includes('Copied text') ||
								el.textContent.includes('Paste') ||
								el.textContent.includes('텍스트')) {
								el.click();
								await new Promise(r => setTimeout(r, 500));
								break;
							}
						}
					}

					// textarea 찾아서 내용 입력
					const textarea = document.querySelector('textarea, [contenteditable="true"]');
					if (textarea) {
						const fullContent = '# ' + title + '\\n\\n' + content;
						if (textarea.tagName === 'TEXTAREA') {
							textarea.value = fullContent;
							textarea.dispatchEvent(new Event('input', { bubbles: true }));
						} else {
							textarea.textContent = fullContent;
							textarea.dispatchEvent(new InputEvent('input', { bubbles: true }));
						}
						await new Promise(r => setTimeout(r, 300));

						// 확인 버튼 클릭
						const confirmBtn = Array.from(document.querySelectorAll('button')).find(
							btn => btn.textContent.includes('Insert') ||
								   btn.textContent.includes('Add') ||
								   btn.textContent.includes('추가')
						);
						if (confirmBtn) {
							confirmBtn.click();
							return { success: true };
						}
					}

					// 실패 시 클립보드에 복사
					const fullContent = '# ' + title + '\\n\\n' + content;
					await navigator.clipboard.writeText(fullContent);
					return { success: false, clipboard: true };
				}

				// 메시지 리스너
				window.addEventListener('message', async (event) => {
					if (event.data.type === 'obsidian-bridge') {
						const { action, payload } = event.data;
						let result = null;

						switch(action) {
							case 'getPageState':
								result = analyzePageState();
								break;
							case 'getNotebooks':
								result = getNotebookList();
								break;
							case 'addSource':
								result = await addSource(payload.content, payload.title);
								break;
							case 'navigateTo':
								window.location.href = payload.url;
								result = { success: true };
								break;
						}

						// 결과 전송
						if (window.require) {
							const { ipcRenderer } = window.require('electron');
							ipcRenderer.sendToHost('obsidian-bridge-response', { action, result });
						}
					}
				});

				// 초기 상태 전송
				setTimeout(() => {
					const state = analyzePageState();
					if (window.require) {
						const { ipcRenderer } = window.require('electron');
						ipcRenderer.sendToHost('obsidian-bridge-response', {
							action: 'pageStateChanged',
							result: state
						});
					}
				}, 1000);

				// URL 변경 감지
				let lastPath = window.location.pathname;
				setInterval(() => {
					if (window.location.pathname !== lastPath) {
						lastPath = window.location.pathname;
						const state = analyzePageState();
						if (window.require) {
							const { ipcRenderer } = window.require('electron');
							ipcRenderer.sendToHost('obsidian-bridge-response', {
								action: 'pageStateChanged',
								result: state
							});
						}
					}
				}, 1000);
			})();
		`;

		try {
			await this.webview.executeJavaScript(script);
		} catch (error) {
			console.error('[NotebookLM] Script injection failed:', error);
		}
	}

	// 웹뷰로 메시지 보내기
	sendToWebview(action: string, payload?: any) {
		if (this.webview) {
			this.webview.executeJavaScript(`
				window.postMessage({ type: 'obsidian-bridge', action: '${action}', payload: ${JSON.stringify(payload || {})} }, '*');
			`);
		}
	}

	// 웹뷰 메시지 처리
	handleWebviewMessage(event: any) {
		const { action, result } = event.args[0] || {};

		if (action === 'pageStateChanged') {
			this.plugin.currentPageState = result;
			this.plugin.updateStatusBar();
		}
	}

	// 대기열에서 노트 추가
	async addFromQueue() {
		const pendingNotes = Array.from(this.plugin.noteQueue.entries())
			.filter(([, item]) => item.status === 'pending');

		if (pendingNotes.length === 0) {
			new Notice(t('notice.emptyQueue'));
			return;
		}

		// 현재 노트북 안에 있는지 확인
		if (!this.plugin.currentPageState?.isInsideNotebook) {
			new Notice(t('notice.selectNotebook'));
			return;
		}

		const [id, item] = pendingNotes[0];

		new Notice(t('notice.addingFromQueue', { title: item.note.title }));

		this.sendToWebview('addSource', {
			title: item.note.title,
			content: item.note.content
		});

		// 대기열에서 제거
		setTimeout(() => {
			this.plugin.noteQueue.delete(id);
			this.plugin.updateStatusBar();
			new Notice(t('notice.addedFromQueue', { title: item.note.title }));
		}, 2000);
	}
}

// 노트북 선택 모달
class NotebookSelectModal extends Modal {
	plugin: StarNotebookLMPlugin;
	notebooks: NotebookInfo[];
	onSelect: (notebook: NotebookInfo | null) => void;
	noteTitle: string;

	constructor(app: App, plugin: StarNotebookLMPlugin, notebooks: NotebookInfo[], noteTitle: string, onSelect: (notebook: NotebookInfo | null) => void) {
		super(app);
		this.plugin = plugin;
		this.notebooks = notebooks;
		this.noteTitle = noteTitle;
		this.onSelect = onSelect;
	}

	onOpen() {
		this.renderContent();
	}

	renderContent() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('notebooklm-select-modal');

		// 헤더
		const headerDiv = contentEl.createDiv('modal-header-row');
		headerDiv.style.display = 'flex';
		headerDiv.style.justifyContent = 'space-between';
		headerDiv.style.alignItems = 'center';
		headerDiv.createEl('h2', { text: t('modal.selectNotebook') });

		// 새로고침 버튼
		const refreshBtn = headerDiv.createEl('button', { text: t('modal.refresh'), cls: 'mod-cta' });
		refreshBtn.style.fontSize = '12px';
		refreshBtn.style.padding = '4px 12px';
		refreshBtn.onclick = async () => {
			refreshBtn.textContent = t('modal.loading');
			refreshBtn.disabled = true;
			try {
				this.notebooks = await this.plugin.getNotebooksFromWebview();
				this.renderContent();
			} catch {
				refreshBtn.textContent = t('modal.refresh');
				refreshBtn.disabled = false;
				new Notice(t('notice.refreshFailed'));
			}
		};

		contentEl.createEl('p', {
			text: t('modal.whereToAdd', { title: this.noteTitle }),
			cls: 'modal-description'
		});

		// 새 노트북 만들기 섹션
		const newSection = contentEl.createDiv('modal-section');
		newSection.createEl('h3', { text: t('modal.newNotebook') });

		const newItem = newSection.createDiv('notebook-item new');
		newItem.innerHTML = `
			<span class="notebook-icon">+</span>
			<div class="notebook-info">
				<span class="notebook-title">${t('modal.createNew')}</span>
				<span class="notebook-desc">${t('modal.createNewDesc')}</span>
			</div>
		`;
		newItem.onclick = () => {
			this.onSelect(null);
			this.close();
		};

		// 기존 노트북 섹션
		if (this.notebooks.length > 0) {
			const existingSection = contentEl.createDiv('modal-section');
			existingSection.createEl('h3', { text: t('modal.existingNotebooks', { count: this.notebooks.length }) });

			const list = existingSection.createDiv('notebook-list');

			this.notebooks.forEach(notebook => {
				const item = list.createDiv('notebook-item');
				item.innerHTML = `
					<span class="notebook-icon">📓</span>
					<div class="notebook-info">
						<span class="notebook-title">${notebook.title}</span>
					</div>
				`;
				item.onclick = () => {
					this.onSelect(notebook);
					this.close();
				};
			});
		} else {
			const emptyMsg = contentEl.createDiv('empty-message');
			emptyMsg.innerHTML = `
				<p>${t('modal.noNotebooks')}</p>
				<p class="hint">${t('modal.noNotebooksHint')}</p>
			`;
		}

		// 취소 버튼
		const footer = contentEl.createDiv('modal-footer');
		const cancelBtn = footer.createEl('button', { text: t('modal.cancel') });
		cancelBtn.onclick = () => this.close();
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

class StarNotebookLMSettingTab extends PluginSettingTab {
	plugin: StarNotebookLMPlugin;

	constructor(app: App, plugin: StarNotebookLMPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: t('settings.title') });

		// 언어 설정 (최상단)
		new Setting(containerEl)
			.setName(t('settings.language'))
			.setDesc(t('settings.languageDesc'))
			.addDropdown(dropdown => dropdown
				.addOption('auto', t('settings.langAuto'))
				.addOption('ko', t('settings.langKo'))
				.addOption('en', t('settings.langEn'))
				.setValue(this.plugin.settings.language)
				.onChange(async (value: string) => {
					this.plugin.settings.language = value as 'auto' | 'ko' | 'en';
					currentLang = getLanguage(this.plugin.settings.language);
					await this.plugin.saveSettings();
					this.display(); // 설정 UI 리프레시
				}));

		new Setting(containerEl)
			.setName(t('settings.includeMetadata'))
			.setDesc(t('settings.includeMetadataDesc'))
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.includeMetadata)
				.onChange(async (value) => {
					this.plugin.settings.includeMetadata = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName(t('settings.includeFrontmatter'))
			.setDesc(t('settings.includeFrontmatterDesc'))
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.includeFrontmatter)
				.onChange(async (value) => {
					this.plugin.settings.includeFrontmatter = value;
					await this.plugin.saveSettings();
				}));

		// 소스 추가 방식 선택
		new Setting(containerEl)
			.setName(t('settings.sourceMethod'))
			.setDesc(t('settings.sourceMethodDesc'))
			.addDropdown(dropdown => dropdown
				.addOption('api', t('settings.sourceApi'))
				.addOption('dom', t('settings.sourceDom'))
				.setValue(this.plugin.settings.sourceAddMethod)
				.onChange(async (value: string) => {
					this.plugin.settings.sourceAddMethod = value as SourceAddMethod;
					await this.plugin.saveSettings();
				}));

		// 사용법
		containerEl.createEl('h3', { text: t('settings.usage') });

		const usageList = containerEl.createEl('div');
		usageList.style.marginLeft = '8px';

		usageList.createEl('p', {
			text: t('settings.usage1')
		});
		usageList.createEl('p', {
			text: t('settings.usage2')
		});
		usageList.createEl('p', {
			text: t('settings.usage3')
		});

		const methodList = usageList.createEl('ul');
		methodList.style.marginLeft = '16px';
		methodList.style.marginTop = '4px';

		methodList.createEl('li', {
			text: t('settings.usageMethod1')
		});
		methodList.createEl('li', {
			text: t('settings.usageMethod2')
		});
		methodList.createEl('li', {
			text: t('settings.usageMethod3')
		});
		methodList.createEl('li', {
			text: t('settings.usageMethod4')
		});

		usageList.createEl('p', {
			text: t('settings.usage4')
		});
	}
}

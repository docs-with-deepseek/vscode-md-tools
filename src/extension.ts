import * as vscode from 'vscode';
import MarkdownIt from 'markdown-it';

class MdToolsViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'md-tools-view';
  public static readonly viewTypeSecondary = 'md-tools-view-secondary';

  private _view?: vscode.WebviewView;

  constructor(private readonly _extensionUri: vscode.Uri) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void | Thenable<void> {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri],
    };

    webviewView.webview.html = this._getHtmlContent(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((message) => {
      switch (message.command) {
        case 'insertNonBreakingSpace':
          this._insertNonBreakingSpace();
          break;
        case 'wrapFrenchQuotes':
          this._wrapFrenchQuotes();
          break;
        case 'insertNonBreakingHyphen':
          this._insertNonBreakingHyphen();
          break;
        case 'replaceArrowToGreater':
          this._replaceArrowToGreater();
          break;
        case 'insertMdImage':
          this._insertMdImage();
          break;
        case 'uol1':
          this._uol1();
          break;
        case 'wrapKbd':
          this._wrapKbd();
          break;
        case 'toggleSecondarySidebar':
          vscode.commands.executeCommand('workbench.view.extension.md-tools-secondary');
          break;
      }
    });
  }

  private _insertNonBreakingSpace() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          editBuilder.insert(selection.start, '\u00A0');
        } else {
          editBuilder.insert(selection.active, '\u00A0');
        }
      });
    });
  }

  private _replaceArrowToGreater() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          const text = editor.document.getText(selection);
          const replaced = text.replace(/\u2192/g, '>');
          editBuilder.replace(selection, replaced);
        }
      });
    });
  }

  private _insertMdImage() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          editBuilder.insert(selection.start, '![](./img/.png){width=600px}');
        } else {
          editBuilder.insert(selection.active, '![](./img/.png){width=600px}');
        }
      });
    });
  }

  private _wrapKbd() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          const text = editor.document.getText(selection);
          editBuilder.replace(selection, `<kbd>${text}</kbd>`);
        } else {
          editBuilder.insert(selection.active, '<kbd></kbd>');
        }
      });
    });
  }

  private _uol1() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    try {
      editor.edit((editBuilder) => {
        editor.selections.forEach((selection) => {
          if (selection.isEmpty) {
            return;
          }
          const text = editor.document.getText(selection);
          const processed = this._processUol1(text);

          if (processed !== text) {
            editBuilder.replace(selection, processed);
          }
        });
      });
    } catch (e) {
      vscode.window.showErrorMessage('uol_1 error: ' + String(e));
    }
  }

  private _processUol1(text: string): string {
    const lines = text.split('\n');
    const md = new MarkdownIt();
    const tokens = md.parse(text, {});

    interface BulletInfo {
      lineIdx: number;
      textLines: string[];
      marker: string;
    }

    interface BulletContext {
      level: number;
      bullets: BulletInfo[];
      currentTexts: string[] | null;
      currentFirstLine: number;
      currentItemLevel: number;
    }

    const edits: Array<{ lineIdx: number; endLineIdx: number; newLines: string[] }> = [];
    const groups: BulletInfo[][] = [[]];
    const orderedItems: Array<{ lineIdx: number; text: string; marker: string }> = [];
    let groupIdx = 0;
    let orderedListLevel = -1;
    let orderedItemTexts: string[] | null = null;
    let orderedItemFirstLine = -1;
    const stack: BulletContext[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];

      // ordered_list: track level, each list_item starts a new bullet group
      if (t.type === 'ordered_list_open') {
        orderedListLevel = t.level;
      }
      if (t.type === 'ordered_list_close') {
        orderedListLevel = -1;
        orderedItemTexts = null;
        orderedItemFirstLine = -1;
        groupIdx++;
        groups[groupIdx] = [];
      }

      // Each ordered list_item starts a new bullet group
      if (orderedListLevel >= 0 && t.type === 'list_item_open' && t.level === orderedListLevel + 1) {
        groupIdx++;
        groups[groupIdx] = [];
        orderedItemTexts = [];
        orderedItemFirstLine = t.map ? t.map[0] : -1;
      }
      if (orderedItemTexts && t.type === 'paragraph_open' && t.map && t.level === orderedListLevel + 2) {
        const pStart = t.map[0];
        const pEnd = t.map[1];
        if (orderedItemFirstLine < 0) {
          orderedItemFirstLine = pStart;
        }
        for (let li = pStart; li < pEnd; li++) {
          if (li === orderedItemFirstLine) {
            const m = lines[li].match(/^\s*\d+\.\s+(.*)/);
            if (m) {
              orderedItemTexts.push(m[1]);
            }
          } else {
            const contMatch = lines[li].match(/^(\s+)(.+)/);
            if (contMatch) {
              orderedItemTexts.push(contMatch[2]);
            }
          }
        }
      }
      if (orderedItemTexts && t.type === 'list_item_close' && t.level === orderedListLevel + 1) {
        const markerMatch = orderedItemFirstLine >= 0 ? lines[orderedItemFirstLine].match(/^(\s*\d+\.\s+)/) : null;
        orderedItems.push({
          lineIdx: orderedItemFirstLine,
          text: orderedItemTexts.join('\n'),
          marker: markerMatch ? markerMatch[1] : '',
        });
        orderedItemTexts = null;
        orderedItemFirstLine = -1;
      }

      if (t.type === 'bullet_list_open') {
        stack.push({
          level: t.level,
          bullets: [],
          currentTexts: null,
          currentFirstLine: -1,
          currentItemLevel: -1,
        });
      }

      // list_item_open that is a direct child of the topmost bullet_list
      if (stack.length > 0 && t.type === 'list_item_open' && t.level === stack[stack.length - 1].level + 1) {
        const ctx = stack[stack.length - 1];
        ctx.currentTexts = [];
        ctx.currentFirstLine = t.map ? t.map[0] : -1;
        ctx.currentItemLevel = t.level;
      }

      // paragraph_open inside the current list_item: collect text from paragraph.map
      if (stack.length > 0) {
        const ctx = stack[stack.length - 1];
        if (ctx.currentTexts && t.type === 'paragraph_open' && t.map) {
          const pStart = t.map[0];
          const pEnd = t.map[1];

          if (ctx.currentFirstLine < 0) {
            ctx.currentFirstLine = pStart;
          }

          for (let li = pStart; li < pEnd; li++) {
            if (li === ctx.currentFirstLine) {
              const m = lines[li].match(/^(\s*[-*]\s+)(.*)/);
              if (m) {
                ctx.currentTexts.push(m[2]);
              }
            } else {
              const contMatch = lines[li].match(/^(\s+)(.+)/);
              if (contMatch) {
                ctx.currentTexts.push(contMatch[2]);
              }
            }
          }
        }
      }

      // list_item_close: finish current bullet
      if (stack.length > 0) {
        const ctx = stack[stack.length - 1];
        if (ctx.currentTexts && t.type === 'list_item_close' && t.level === ctx.currentItemLevel) {
          const markerMatch = ctx.currentFirstLine >= 0 ? lines[ctx.currentFirstLine].match(/^(\s*[-*]\s+)/) : null;
          ctx.bullets.push({
            lineIdx: ctx.currentFirstLine,
            textLines: [...ctx.currentTexts],
            marker: markerMatch ? markerMatch[1] : '',
          });
          ctx.currentTexts = null;
          ctx.currentItemLevel = -1;
          ctx.currentFirstLine = -1;
        }
      }

      // bullet_list_close: pop and collect bullets into current group
      if (stack.length > 0 && t.type === 'bullet_list_close' && t.level === stack[stack.length - 1].level) {
        const ctx = stack.pop()!;
        if (ctx.bullets.length > 0) {
          if (!groups[groupIdx]) {
            groups[groupIdx] = [];
          }
          groups[groupIdx].push(...ctx.bullets);
        }
      }
    }

    // Process each group: last bullet in each group keeps its period
    for (const group of groups) {
      if (group.length === 0) {
        continue;
      }

      let maxLineIdx = -1;
      for (const b of group) {
        if (b.lineIdx > maxLineIdx) {
          maxLineIdx = b.lineIdx;
        }
      }

      for (const bullet of group) {
        let combined = bullet.textLines.join('\n');

        // First text character: lowercase if letter
        const firstNonSpaceMatch = combined.match(/[^\s]/);
        if (firstNonSpaceMatch) {
          const ch = firstNonSpaceMatch[0];
          if (/[\u0400-\u042F]/.test(ch)) {
            const idx = firstNonSpaceMatch.index!;
            combined = combined.substring(0, idx) + ch.toLowerCase() + combined.substring(idx + 1);
          }
        }

        // Non-last bullet: ensure ending is ';'
        if (bullet.lineIdx !== maxLineIdx) {
          const cleaned = combined.replace(/[\s\n]+$/, '');
          if (cleaned.length > 0 && (cleaned[cleaned.length - 1] === '.' || cleaned[cleaned.length - 1] === ',')) {
            const lastIdx = cleaned.length - 1;
            combined = combined.substring(0, lastIdx) + ';' + combined.substring(lastIdx + 1);
          } else if (cleaned.length > 0 && !/[.,!?:;…]$/.test(cleaned)) {
            combined = combined.replace(/[\s\n]+$/, '') + ';';
          }
        } else {
          // Last bullet: add period if no sentence-ending punctuation
          const cleaned = combined.replace(/[\s\n]+$/, '');
          if (cleaned.length > 0 && !/[.!?:]$/.test(cleaned)) {
            combined = combined.replace(/[\s\n]+$/, '') + '.';
          }
        }

        // Rebuild lines
        const newTextLines = combined.split('\n');
        const newLines: string[] = [];

        for (let k = 0; k < newTextLines.length; k++) {
          if (k === 0) {
            newLines.push(bullet.marker + newTextLines[k]);
          } else {
            const contLineIdx = bullet.lineIdx + k;
            if (contLineIdx < lines.length) {
              const origIndent = lines[contLineIdx].match(/^(\s+)/);
              newLines.push((origIndent ? origIndent[1] : '  ') + newTextLines[k]);
            }
          }
        }

        edits.push({
          lineIdx: bullet.lineIdx,
          endLineIdx: bullet.lineIdx + bullet.textLines.length - 1,
          newLines,
        });
      }
    }

    // Process ordered items: add period if no ending punctuation
    for (const item of orderedItems) {
      let combined = item.text;
      const cleaned = combined.replace(/[\s\n]+$/, '');
      if (cleaned.length > 0 && !/[.!?:]$/.test(cleaned)) {
        combined = combined.replace(/[\s\n]+$/, '') + '.';
      }

      if (combined !== item.text) {
        const newTextLines = combined.split('\n');
        const newLines: string[] = [];
        for (let k = 0; k < newTextLines.length; k++) {
          if (k === 0) {
            newLines.push(item.marker + newTextLines[k]);
          } else {
            const contLineIdx = item.lineIdx + k;
            if (contLineIdx < lines.length) {
              const origIndent = lines[contLineIdx].match(/^(\s+)/);
              newLines.push((origIndent ? origIndent[1] : '  ') + newTextLines[k]);
            }
          }
        }
        edits.push({
          lineIdx: item.lineIdx,
          endLineIdx: item.lineIdx,
          newLines,
        });
      }
    }

    // Apply edits in reverse order
    for (let e = edits.length - 1; e >= 0; e--) {
      const edit = edits[e];
      for (let k = 0; k < edit.newLines.length; k++) {
        const targetLine = edit.lineIdx + k;
        if (targetLine <= edit.endLineIdx) {
          lines[targetLine] = edit.newLines[k];
        }
      }
    }

    return lines.join('\n');
  }

  private _insertNonBreakingHyphen() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          editBuilder.insert(selection.start, '\u2011');
        } else {
          editBuilder.insert(selection.active, '\u2011');
        }
      });
    });
  }

  private _wrapFrenchQuotes() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          const text = editor.document.getText(selection);
          editBuilder.replace(selection, `\u00AB${text}\u00BB`);
        } else {
          editBuilder.insert(selection.active, '\u00AB\u00BB');
        }
      });
    });
  }

  private _getHtmlContent(webview: vscode.Webview): string {
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'resources', 'panel.css')
    );

    return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${styleUri}">
</head>
<body>
  <div class="section">
    <div class="grid">
      <button class="btn btn-toggle" data-command="toggleSecondarySidebar" title="Открыть панель справа (Secondary Sidebar)">
        &rarr;|
      </button>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Спецсимволы</div>
    <div class="grid">
      <button class="btn" data-command="insertNonBreakingSpace" title="Вставить неразрывный пробел">
        &amp;nbsp;
      </button>
      <button class="btn" data-command="insertNonBreakingHyphen" title="Вставить неразрывный дефис">
        &amp;#8209;
      </button>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Простые макросы</div>
    <div class="grid">
      <button class="btn" data-command="wrapFrenchQuotes" title="Обернуть в кавычки «»">
        &laquo;&raquo;
      </button>
      <button class="btn" data-command="insertMdImage" title="Вставить шаблон img">
        img
      </button>
      <button class="btn" data-command="wrapKbd" title="Обернуть в тег kbd">
        &lt;kbd&gt;
      </button>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Замены</div>
    <div class="grid">
      <button class="btn" data-command="replaceArrowToGreater" title="Заменить → на >">
        &rarr; &gt;
      </button>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Сложные макросы</div>
    <div class="grid">
      <button class="btn" data-command="uol1" title="Обработка вложенных списков">
        uol_1
      </button>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    document.querySelectorAll('.btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const command = btn.dataset.command;
        if (command) {
          vscode.postMessage({ command });
        }
      });
    });
  </script>
</body>
</html>`;
  }
}

export function activate(context: vscode.ExtensionContext) {
  const provider = new MdToolsViewProvider(context.extensionUri);
  const providerSecondary = new MdToolsViewProvider(context.extensionUri);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(MdToolsViewProvider.viewType, provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(MdToolsViewProvider.viewTypeSecondary, providerSecondary, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.insertNonBreakingSpace', () => {
      provider['_insertNonBreakingSpace']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.wrapFrenchQuotes', () => {
      provider['_wrapFrenchQuotes']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.insertNonBreakingHyphen', () => {
      provider['_insertNonBreakingHyphen']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.replaceArrowToGreater', () => {
      provider['_replaceArrowToGreater']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.insertMdImage', () => {
      provider['_insertMdImage']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.uol1', () => {
      provider['_uol1']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.wrapKbd', () => {
      provider['_wrapKbd']();
    })
  );
}

export function deactivate() {}

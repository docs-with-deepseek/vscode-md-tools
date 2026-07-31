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
        case 'ul':
          this._ul();
          break;
        case 'ol':
          this._ol();
          break;
        case 'todoInsert':
          this._todoInsert();
          break;
        case 'todoStr':
          this._todoStr();
          break;
        case 'wrapKbd':
          this._wrapKbd();
          break;
        case 'insertAnchor':
          this._insertAnchor();
          break;
        case 'olC':
          this._olC();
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

  private _insertAnchor() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        const startLine = selection.start.line;
        const endLine = selection.end.line;

        if (endLine - startLine > 0) {
          vscode.window.showErrorMessage('Ошибка: выделено больше одной строки');
          return;
        }

        const lineIdx = selection.active.line;
        const lineText = editor.document.lineAt(lineIdx).text;

        const headingText = lineText.replace(/^#+\s*/, '').trim();
        const id = headingText.toLowerCase().replace(/\s+/g, '-');

        const endOfLine = new vscode.Position(lineIdx, lineText.length);
        editBuilder.insert(endOfLine, `\n<div id="${id}"></div>`);
      });
    });
  }

  private _olC() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (selection.isEmpty) {
          return;
        }
        const doc = editor.document;

        const start = new vscode.Position(selection.start.line, 0);
        const lastLine =
          selection.end.character === 0 && selection.end.line > selection.start.line
            ? selection.end.line - 1
            : selection.end.line;
        const end = new vscode.Position(lastLine, doc.lineAt(lastLine).text.length);
        const lineRange = new vscode.Range(start, end);

        const text = doc.getText(lineRange);
        const processed = this._processOlC(text);

        if (processed !== text) {
          editBuilder.replace(lineRange, processed);
        }
      });
    });
  }

  private _processOlC(text: string): string {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    let counter = 0;
    const out: string[] = [];

    for (const line of lines) {
      const olMatch = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
      const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);

      if (olMatch) {
        counter++;
        out.push(`${olMatch[1]}${counter}. ${this._capitalizeFirstCyrillic(this._ensureEndPeriod(olMatch[3]))}`);
      } else if (ulMatch) {
        counter++;
        out.push(`${ulMatch[1]}${counter}. ${this._capitalizeFirstCyrillic(this._ensureEndPeriod(ulMatch[2]))}`);
      } else {
        out.push(line);
      }
    }

    return out.join('\n');
  }

  private _capitalizeFirstCyrillic(text: string): string {
    const match = text.match(/[а-яё]/i);
    if (!match) {
      return text;
    }
    const idx = match.index!;
    return text.substring(0, idx) + text[idx].toUpperCase() + text.substring(idx + 1);
  }

  private _ensureEndPeriod(text: string): string {
    const trimmed = text.trimEnd();
    if (!trimmed || /[.!?]$/.test(trimmed)) {
      return trimmed;
    }
    return trimmed + '.';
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

  private _ul() {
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
          const processed = this._processUl(text);

          if (processed !== text) {
            editBuilder.replace(selection, processed);
          }
        });
      });
    } catch (e) {
      vscode.window.showErrorMessage('ul error: ' + String(e));
    }
  }

  private _ol() {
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
          const processed = this._processOl(text);

          if (processed !== text) {
            editBuilder.replace(selection, processed);
          }
        });
      });
    } catch (e) {
      vscode.window.showErrorMessage('ol error: ' + String(e));
    }
  }

  private _splitItems(text: string): string[] {
    const items: string[] = [];
    let depth = 0;
    let inBacktick = false;
    let current = '';

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '`') {
        inBacktick = !inBacktick;
      }
      if (!inBacktick) {
        if (ch === '(') {
          depth++;
        }
        if (ch === ')') {
          depth--;
        }
      }
      if (ch === ',' && depth === 0 && !inBacktick) {
        const trimmed = current.trim();
        if (trimmed) {
          items.push(trimmed);
        }
        current = '';
        if (i + 1 < text.length && text[i + 1] === ' ') {
          i++;
        }
        continue;
      }
      current += ch;
    }

    const trimmed = current.trim();
    if (trimmed) {
      items.push(trimmed);
    }

    return items;
  }

  private _processUl(text: string): string {
    const colonIdx = text.indexOf(':');
    let prefix = '';
    let itemsText = text;

    if (colonIdx >= 0) {
      prefix = text.substring(0, colonIdx + 1);
      itemsText = text.substring(colonIdx + 1).trim();
    }

    if (!itemsText) {
      return text;
    }

    const items = this._splitItems(itemsText);
    if (items.length === 0) {
      return text;
    }

    const resultItems = items.map((item, idx) => {
      const trimmed = item.trim();
      if (idx === items.length - 1) {
        if (/[.!?]$/.test(trimmed)) {
          return `* ${trimmed}`;
        }
        return `* ${trimmed}.`;
      }
      const cleaned = trimmed.replace(/[,.;:]+$/, '').trim();
      return `* ${cleaned};`;
    });

    if (prefix) {
      return prefix + '\n\n' + resultItems.join('\n');
    }
    return resultItems.join('\n');
  }

  private _processOl(text: string): string {
    const colonIdx = text.indexOf(':');
    let prefix = '';
    let itemsText = text;

    if (colonIdx >= 0) {
      prefix = text.substring(0, colonIdx + 1);
      itemsText = text.substring(colonIdx + 1).trim();
    }

    if (!itemsText) {
      return text;
    }

    const items = this._splitItems(itemsText);
    if (items.length === 0) {
      return text;
    }

    const resultItems = items.map((item, idx) => {
      const trimmed = item.trim();
      const num = idx + 1;
      if (/[.!?]$/.test(trimmed)) {
        return `${num}. ${trimmed}`;
      }
      return `${num}. ${trimmed}.`;
    });

    if (prefix) {
      return prefix + '\n\n' + resultItems.join('\n');
    }
    return resultItems.join('\n');
  }

  private _todoInsert() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    const doc = editor.document;
    const fullText = doc.getText();

    let maxNum = 0;
    const todoRegex = /TODO#(\d+)/g;
    let match: RegExpExecArray | null;
    while ((match = todoRegex.exec(fullText)) !== null) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) {
        maxNum = num;
      }
    }
    const nextNum = maxNum + 1;
    const todoTag = `(TODO#${nextNum} str#)`;

    const cursorLine = editor.selection.active.line;
    const lineText = doc.lineAt(cursorLine).text.trim();

    const lines = fullText.split('\n');
    let todoHeadingLine = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^#\s+TODO\s*$/i.test(lines[i])) {
        todoHeadingLine = i;
      }
    }

    editor.edit((editBuilder) => {
      editor.selections.forEach((selection) => {
        if (!selection.isEmpty) {
          editBuilder.insert(selection.start, todoTag);
        } else {
          editBuilder.insert(selection.active, todoTag);
        }
      });

      if (todoHeadingLine >= 0) {
        let lastEntryLine = todoHeadingLine;
        for (let i = todoHeadingLine + 1; i < lines.length; i++) {
          if (/^\d+\.\s+TODO#\d+/.test(lines[i])) {
            lastEntryLine = i;
          }
        }
        const pos = doc.lineAt(lastEntryLine).range.end;
        editBuilder.insert(pos, `\n${nextNum}. TODO#${nextNum} str# - ${lineText}`);
      } else {
        const lastLine = doc.lineAt(doc.lineCount - 1).text;
        const prefix = lastLine.trim() === '' ? '' : '\n';
        editBuilder.insert(doc.lineAt(doc.lineCount - 1).range.end, `${prefix}\n# TODO\n\n${nextNum}. TODO#${nextNum} str# - ${lineText}\n`);
      }
    });
  }

  private _todoStr() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    const doc = editor.document;
    const fullText = doc.getText();
    const lines = fullText.split('\n');

    let todoSectionStart = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^#\s+TODO\s*$/i.test(lines[i])) {
        todoSectionStart = i;
        break;
      }
    }

    const todoLineMap = new Map<number, number>();
    const bodyEnd = todoSectionStart >= 0 ? todoSectionStart : lines.length;

    const inlineRegex = /\(TODO#(\d+)\s+str#(\d*)\)/g;
    let match: RegExpExecArray | null;
    while ((match = inlineRegex.exec(fullText)) !== null) {
      const matchLine = doc.positionAt(match.index).line;
      if (matchLine < bodyEnd) {
        const todoNum = parseInt(match[1], 10);
        todoLineMap.set(todoNum, matchLine + 1);
      }
    }

    editor.edit((editBuilder) => {
      const inlineRegex2 = /\(TODO#(\d+)\s+str#(\d*)\)/g;
      while ((match = inlineRegex2.exec(fullText)) !== null) {
        const matchLine = doc.positionAt(match.index).line;
        if (todoSectionStart >= 0 && matchLine >= todoSectionStart) {
          continue;
        }
        const todoNum = parseInt(match[1], 10);
        const newLineNum = todoLineMap.get(todoNum);
        if (newLineNum === undefined) {
          continue;
        }
        const oldNum = match[2];
        const valueStart = match.index + `(TODO#${todoNum} str#`.length;
        const startPos = doc.positionAt(valueStart);
        const endPos = doc.positionAt(valueStart + oldNum.length);
        editBuilder.replace(new vscode.Range(startPos, endPos), String(newLineNum));
      }

      if (todoSectionStart >= 0) {
        const sectionRegex = /^(\d+)\.\s+TODO#(\d+)\s+str#(\d*)\s+-\s+/;
        for (let i = todoSectionStart + 1; i < lines.length; i++) {
          const lineMatch = lines[i].match(sectionRegex);
          if (!lineMatch) {
            continue;
          }
          const todoNum = parseInt(lineMatch[2], 10);
          const newLineNum = todoLineMap.get(todoNum);
          if (newLineNum === undefined) {
            continue;
          }
          const oldNum = lineMatch[3];
          const prefix = `${lineMatch[1]}. TODO#${todoNum} str#`;
          const valueCol = prefix.length;
          const startPos = new vscode.Position(i, valueCol);
          const endPos = new vscode.Position(i, valueCol + oldNum.length);
          editBuilder.replace(new vscode.Range(startPos, endPos), String(newLineNum));
        }
      }
    });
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
      <button class="btn" data-command="insertAnchor" title="Создать якорь для заголовка">
        anchor
      </button>
      <button class="btn" data-command="olC" title="Преобразовать uol в ol, добавить точки">
        ol_c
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
      <button class="btn" data-command="ul" title="Преобразовать в ненумерованный список">
        ul
      </button>
      <button class="btn" data-command="ol" title="Преобразовать в нумерованный список">
        ol
      </button>
      <button class="btn" data-command="todoInsert" title="Вставить TODO#N и добавить в список задач внизу">
        TODO#_
      </button>
      <button class="btn" data-command="todoStr" title="Проставить номера строк для всех TODO">
        TODO str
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
    vscode.commands.registerCommand('md-tools.ul', () => {
      provider['_ul']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.ol', () => {
      provider['_ol']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.todoInsert', () => {
      provider['_todoInsert']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.todoStr', () => {
      provider['_todoStr']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.wrapKbd', () => {
      provider['_wrapKbd']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.insertAnchor', () => {
      provider['_insertAnchor']();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('md-tools.olC', () => {
      provider['_olC']();
    })
  );
}

export function deactivate() {}

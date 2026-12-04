/** Every part of the workbench, explained like a teacher pointing at the screen. */
export interface TourStop {
  target: string;
  title: string;
  body: string;
}

export const WORKBENCH_TOUR: TourStop[] = [
  {
    target: 'activity',
    title: 'Activity Bar',
    body: 'The column of icons on the far left switches what the side bar shows: Explorer (your files), Search, Source Control (Git), Run, and Extensions. Real VS Code has the same bar in the same place.',
  },
  {
    target: 'explorer',
    title: 'Explorer',
    body: 'Every file in your project folder. A website really is just a folder of text files, and this is it. Click a file to open it.',
  },
  {
    target: 'new-file',
    title: 'New File',
    body: 'Creates a file in the project. The ending of the name (.html, .css, .js) tells the editor which language it is, so it can colour and check your code.',
  },
  {
    target: 'tabs',
    title: 'Editor tabs',
    body: 'Each open file gets a tab, like in a browser. Professionals keep the HTML and CSS of a page open side by side and jump between them.',
  },
  {
    target: 'editor',
    title: 'The editor',
    body: 'Where you write code. Colours show tags, attributes and values; suggestions pop up as you type; Emmet expands shortcuts (type ! then Tab in an HTML file). Hover any word and I explain it.',
  },
  {
    target: 'panel',
    title: 'Mentor panel',
    body: '“This line” explains the line your cursor is on in plain English. “Whole file” explains every line of the file. “Problems” lists every mistake, why it matters and exactly how to fix it. Click a problem and I fly to it.',
  },
  {
    target: 'status',
    title: 'Status Bar',
    body: 'Line and column of your cursor, the language of the file, and your progress in today’s class. In VS Code this bar also shows Git branch and errors.',
  },
  {
    target: 'preview',
    title: 'Live Preview',
    body: 'Opens your page next to the code and updates as you type, the same way the Live Preview extension does in VS Code.',
  },
  {
    target: 'mentor',
    title: 'Drona, your mentor',
    body: 'Your current step and why professionals do it this way. I don’t stay here: I fly to whatever I’m explaining. When you finish a line I explain it, when you make a mistake I show you where and how to fix it, and when a step passes I move you on.',
  },
];


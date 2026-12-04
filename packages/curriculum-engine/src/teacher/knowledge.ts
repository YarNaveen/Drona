/**
 * What Drona knows about HTML and CSS, written for complete beginners:
 * every entry says what a thing is and why a professional uses it.
 */

export interface Fact {
  what: string;
  why: string;
}

const f = (what: string, why: string): Fact => ({ what, why });

// ---------------------------------------------------------------- HTML tags

export const HTML_TAGS: Record<string, Fact> = {
  '!doctype': f('Declares this file as a modern HTML5 document.', 'Without it, browsers switch to "quirks mode" and lay the page out with old, inconsistent rules.'),
  html: f('The root element that wraps the whole page.', 'Everything else lives inside it. lang="en" tells screen readers and translators which language the page is in.'),
  head: f('The page\'s settings: title, styles, and information for browsers and search engines.', 'Nothing inside <head> is shown on the page itself; it configures how the page behaves.'),
  body: f('Everything visitors actually see.', 'Text, images, links and your navbar all go inside <body>.'),
  title: f('The text shown in the browser tab.', 'It is also the headline Google shows in search results, so describe the page.'),
  meta: f('Extra information about the page for the browser.', 'charset makes letters and emoji display correctly; viewport makes the page fit phone screens.'),
  link: f('Connects another file to this page, usually a stylesheet.', 'One styles.css can then style every page of your site.'),
  style: f('CSS written directly inside the HTML file.', 'Handy for tiny demos; real sites keep CSS in a separate .css file so it can be reused.'),
  script: f('Loads or contains JavaScript.', 'JavaScript adds behaviour: reacting to clicks, loading data, animations.'),
  noscript: f('Content shown only when JavaScript is turned off.', 'A polite fallback for the few visitors without JavaScript.'),
  main: f('The main content of the page.', 'Use one per page. Screen-reader users can jump straight to it.'),
  header: f('The introduction area of a page or section.', 'Usually holds the logo and the navbar. Its name tells browsers what it is.'),
  footer: f('The closing area of a page or section.', 'Usually holds contact details, copyright and secondary links.'),
  nav: f('A group of navigation links.', 'It tells browsers, search engines and screen readers "these are the main links", so blind users can jump straight to them.'),
  section: f('A themed part of the page, usually with its own heading.', 'It gives your page an outline that search engines and screen readers understand.'),
  article: f('A self-contained piece of content, like a blog post or product card.', 'It could be shared on its own and still make sense.'),
  aside: f('Side content related to the page, like a sidebar.', 'Assistive technology knows it is secondary to the main content.'),
  h1: f('The main heading of the page.', 'Use exactly one h1 per page: it tells people and Google what the page is about.'),
  h2: f('A section heading (level 2).', 'Headings form the outline of your page, like chapters in a book.'),
  h3: f('A sub-section heading (level 3).', 'Go down one level at a time: h2, then h3. Don\'t pick a level for its size; use CSS for size.'),
  h4: f('A heading at level 4.', 'Deeper outline levels for long pages.'),
  h5: f('A heading at level 5.', 'Rarely needed; most pages use h1 to h3.'),
  h6: f('A heading at level 6, the smallest.', 'Rarely needed; most pages use h1 to h3.'),
  p: f('A paragraph of text.', 'Browsers add space between paragraphs so text is easy to read.'),
  a: f('A link (the "a" stands for anchor).', 'href sets where it goes; the text between the tags is what people click.'),
  span: f('A small, meaning-free wrapper around some text.', 'Use it to style a few words without changing their meaning.'),
  div: f('A generic box with no meaning.', 'Use it for layout only when no meaningful tag (nav, header, section…) fits.'),
  ul: f('A bulleted (unordered) list.', 'Each item goes in an <li>. Many navbars are built from lists.'),
  ol: f('A numbered (ordered) list.', 'Use it when order matters, like steps in a recipe.'),
  li: f('One item in a list.', 'It must live inside <ul> or <ol>.'),
  dl: f('A description list: terms and their descriptions.', 'Great for glossaries and FAQ-style content.'),
  dt: f('A term in a description list.', 'Followed by its <dd> description.'),
  dd: f('The description of a term in a description list.', 'Belongs right after its <dt>.'),
  img: f('Shows an image.', 'src says which file to show; alt describes it for people who can\'t see it.'),
  picture: f('Offers several versions of an image.', 'Browsers pick the best size or format, which makes pages faster.'),
  source: f('One media option inside <picture>, <video> or <audio>.', 'The browser uses the first one it supports.'),
  video: f('Plays a video.', 'Add controls so people can pause it, and avoid autoplay with sound.'),
  audio: f('Plays sound.', 'Add controls so people can play and pause.'),
  iframe: f('Shows another web page inside this one.', 'Used for embedded maps and videos.'),
  canvas: f('A drawing surface for JavaScript.', 'Games and charts draw onto it pixel by pixel.'),
  svg: f('A vector graphic made of shapes.', 'It stays sharp at any size, perfect for icons and logos.'),
  figure: f('An image, chart or code sample with an optional caption.', 'Ties the media and its <figcaption> together.'),
  figcaption: f('The caption of a <figure>.', 'Explains the media for everyone, including screen readers.'),
  table: f('A table of data in rows and columns.', 'Use tables for data, never for page layout.'),
  thead: f('The header rows of a table.', 'Lets browsers and screen readers know which row holds the column titles.'),
  tbody: f('The body rows of a table.', 'Groups the data rows.'),
  tfoot: f('The footer rows of a table, like totals.', 'Groups summary rows.'),
  tr: f('One row of a table.', 'Holds <th> or <td> cells.'),
  th: f('A header cell in a table.', 'Bold by default, and screen readers announce it with each data cell.'),
  td: f('A data cell in a table.', 'Lives inside a <tr>.'),
  caption: f('The title of a table.', 'Tells everyone what the table is about.'),
  form: f('A form that collects and sends user input.', 'action says where the data goes; method says how (GET or POST).'),
  input: f('A box for the user to type or choose something.', 'type decides what kind: text, email, password, checkbox…'),
  label: f('The visible name of a form field.', 'Clicking it focuses the field, and screen readers read it aloud. Connect it with for="…" and the field\'s id.'),
  button: f('A clickable button.', 'Use <button> for actions (submit, open menu) and <a> for going to another page.'),
  select: f('A dropdown list of choices.', 'Each choice is an <option>.'),
  option: f('One choice in a <select>.', 'value is what gets sent; the text is what people see.'),
  textarea: f('A box for typing several lines of text.', 'Perfect for messages and comments.'),
  fieldset: f('Groups related form fields.', 'With a <legend>, it tells screen readers what the group is about.'),
  legend: f('The title of a <fieldset>.', 'Names the group of fields.'),
  br: f('A line break.', 'Use it inside text (like an address); use CSS margins for spacing between blocks.'),
  hr: f('A thematic break, drawn as a horizontal line.', 'Marks a change of topic.'),
  strong: f('Important text, shown in bold.', 'Screen readers can stress it. Use CSS font-weight if you only want bold looks.'),
  em: f('Emphasised text, shown in italics.', 'Changes the meaning of a sentence, like stressing a word when speaking.'),
  b: f('Bold text without extra importance.', 'Prefer <strong> when the text really is important.'),
  i: f('Italic text without extra emphasis.', 'Often used for icons or foreign words.'),
  small: f('Small print, like legal notes.', 'Says the text is less important.'),
  mark: f('Highlighted text.', 'Like a highlighter pen, e.g. search matches.'),
  code: f('A piece of code.', 'Shown in a monospace font so it reads like code.'),
  pre: f('Preformatted text: spaces and line breaks are kept.', 'Used for code blocks.'),
  blockquote: f('A long quotation from another source.', 'Browsers indent it.'),
  q: f('A short inline quotation.', 'Browsers add quote marks for you.'),
  abbr: f('An abbreviation, like HTML.', 'Add title="…" with the full words.'),
  time: f('A date or time.', 'datetime="2026-12-24" makes it readable by computers too.'),
  address: f('Contact information.', 'Tells search engines this is how to reach you.'),
  details: f('A box that opens and closes.', 'Built-in accordion with no JavaScript needed.'),
  summary: f('The clickable title of a <details> box.', 'What people click to open it.'),
  dialog: f('A pop-up dialog box.', 'Built-in modal with focus handling.'),
  template: f('HTML that isn\'t shown until JavaScript uses it.', 'Used to stamp out repeated pieces, like list items.'),
};

export const HTML_TAG_NAMES = new Set([
  ...Object.keys(HTML_TAGS).filter((t) => t !== '!doctype'),
  'base', 'search', 'menu', 'optgroup', 'datalist', 'output', 'progress', 'meter', 'u', 's', 'sub', 'sup', 'kbd', 'samp', 'var',
  'cite', 'del', 'ins', 'data', 'wbr', 'bdi', 'bdo', 'ruby', 'rt', 'rp', 'map', 'area', 'object', 'embed', 'track', 'slot',
  'colgroup', 'col', 'hgroup',
]);

export const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
export const HEAD_TAGS = new Set(['title', 'meta', 'link', 'base']);

// ---------------------------------------------------------------- HTML attributes

export const HTML_ATTRS: Record<string, Fact> = {
  href: f('Where a link goes, or which file to load.', '"#about" jumps to the element with id="about"; "about.html" opens that page; "styles.css" loads that file.'),
  rel: f('How the linked file relates to this page.', 'rel="stylesheet" tells the browser the file is CSS to apply.'),
  src: f('The file to load, for images, videos and scripts.', 'The path is relative to this HTML file unless it starts with http.'),
  alt: f('A text description of an image.', 'Screen readers read it aloud, and it shows if the image fails to load. Google reads it too.'),
  class: f('A reusable label for styling.', 'Many elements can share a class; CSS targets it with a dot, like .navbar.'),
  id: f('A unique name for one element.', 'Links can jump to it with #name, and JavaScript can find it. Use each id only once per page.'),
  style: f('CSS written right on one element.', 'Quick, but hard to maintain. Professionals put styles in a .css file.'),
  title: f('Extra information shown as a tooltip.', 'Don\'t rely on it for important info: touch screens can\'t hover.'),
  lang: f('The language of the page.', 'Screen readers choose the right pronunciation, and browsers can offer translation.'),
  charset: f('The text encoding of the file.', 'UTF-8 supports every language and emoji.'),
  name: f('The name of a meta setting or form field.', 'For forms, it is the key the data is sent under.'),
  content: f('The value of a meta setting.', 'For viewport it is usually "width=device-width, initial-scale=1.0".'),
  type: f('What kind of thing this is.', 'For inputs: text, email, password, checkbox…; for buttons: submit or button.'),
  value: f('The current or default value.', 'For options and buttons, it is what gets sent with the form.'),
  placeholder: f('Hint text shown in an empty field.', 'It disappears when you type, so always add a <label> too.'),
  for: f('Connects a <label> to the field with that id.', 'Clicking the label then focuses the field.'),
  action: f('Where a form sends its data.', 'A URL on a server that handles the form.'),
  method: f('How a form sends data: GET or POST.', 'POST for anything that changes data or contains private info.'),
  target: f('Where a link opens.', 'target="_blank" opens a new tab; add rel="noopener" for safety.'),
  width: f('The width, in pixels.', 'Setting width and height on images stops the page from jumping while they load.'),
  height: f('The height, in pixels.', 'Setting width and height on images stops the page from jumping while they load.'),
  loading: f('When to load an image or iframe.', 'loading="lazy" waits until it is about to scroll into view, making pages faster.'),
  defer: f('Runs the script after the page is read.', 'The page shows faster and your script can find every element.'),
  async: f('Loads the script without waiting for it.', 'Good for independent scripts like analytics.'),
  disabled: f('Turns a control off.', 'It can\'t be clicked or focused.'),
  checked: f('Starts a checkbox or radio as selected.', 'A boolean attribute: just writing it means "yes".'),
  required: f('The field must be filled in.', 'The browser checks it before sending the form.'),
  role: f('Tells assistive technology what the element is.', 'Only needed when no built-in tag fits.'),
  tabindex: f('Controls keyboard focus order.', 'tabindex="0" makes a custom element focusable.'),
  hidden: f('Hides the element.', 'Like display: none, but in HTML.'),
  download: f('Downloads the link target instead of opening it.', 'Handy for files like PDFs.'),
  srcset: f('Several image files for different screen sizes.', 'Phones download small images, big screens get sharp ones.'),
  controls: f('Shows play and pause buttons.', 'Lets people control audio and video.'),
  autoplay: f('Starts playing immediately.', 'Browsers block autoplay with sound, and it annoys visitors.'),
  datetime: f('A computer-readable date.', 'Search engines and calendars understand it.'),
};

export const KNOWN_ATTRS = new Set([
  ...Object.keys(HTML_ATTRS),
  'media', 'sizes', 'crossorigin', 'integrity', 'loop', 'muted', 'poster', 'label', 'selected', 'multiple', 'pattern', 'autocomplete',
  'autofocus', 'readonly', 'maxlength', 'minlength', 'min', 'max', 'step', 'rows', 'cols', 'colspan', 'rowspan', 'form', 'enctype',
  'novalidate', 'open', 'http-equiv', 'dir', 'draggable', 'spellcheck', 'translate', 'accept', 'list', 'headers', 'scope', 'span',
  'start', 'reversed', 'cite', 'coords', 'shape', 'usemap', 'frameborder', 'allow', 'allowfullscreen', 'referrerpolicy', 'sandbox',
  'xmlns', 'viewbox', 'fill', 'stroke', 'd', 'cx', 'cy', 'r', 'x', 'y', 'nonce', 'decoding', 'fetchpriority', 'popover', 'inert',
  'contenteditable', 'accesskey', 'enterkeyhint', 'inputmode', 'is', 'slot', 'part', 'property', 'itemprop', 'itemscope', 'itemtype',
]);

// ---------------------------------------------------------------- CSS

export const CSS_PROPS: Record<string, Fact> = {
  display: f('How the element lays out itself and its children.', 'display: flex lines children up in a row; grid makes rows and columns; none hides it.'),
  'justify-content': f('How flex or grid items share leftover space along the main direction.', 'space-between pushes the first and last items to the edges: the classic navbar look.'),
  'align-items': f('How flex items line up across the row (usually vertically).', 'center keeps a logo and links neatly on one line even when their heights differ.'),
  'align-content': f('How several lines of wrapped flex items are spaced.', 'Only matters when items wrap onto more than one line.'),
  'align-self': f('Aligns just this one flex item.', 'Overrides align-items for a single child.'),
  'flex-direction': f('The direction flex items flow: row or column.', 'row is the default; column stacks items, often used on phones.'),
  'flex-wrap': f('Whether flex items may wrap onto new lines.', 'wrap lets cards flow onto the next row on small screens.'),
  flex: f('How a flex item grows and shrinks.', 'flex: 1 makes items share the space equally.'),
  'flex-grow': f('How much a flex item grows to fill space.', '1 means "take a share of the leftover space".'),
  'flex-shrink': f('How much a flex item may shrink.', '0 stops it from getting squashed.'),
  'flex-basis': f('The starting size of a flex item.', 'Before growing or shrinking happens.'),
  gap: f('Space between flex or grid items.', 'Cleaner than adding margins to every item.'),
  'row-gap': f('Space between rows.', 'Like gap, but only vertical.'),
  'column-gap': f('Space between columns.', 'Like gap, but only horizontal.'),
  'grid-template-columns': f('Defines the columns of a grid.', 'repeat(3, 1fr) makes three equal columns.'),
  'grid-template-rows': f('Defines the rows of a grid.', 'Often left automatic so rows fit their content.'),
  'grid-column': f('Which columns this grid item spans.', '1 / -1 stretches it across the full width.'),
  'grid-row': f('Which rows this grid item spans.', 'Lets one item be taller than the others.'),
  'grid-template-areas': f('Names areas of a grid layout.', 'Lets you draw your layout with words.'),
  'place-items': f('Shortcut for align-items and justify-items.', 'place-items: center centers content both ways in a grid.'),
  padding: f('Space inside an element, between its edge and its content.', 'Gives content breathing room so it doesn\'t touch the edges.'),
  'padding-top': f('Space inside the element, at the top.', 'Breathing room above the content.'),
  'padding-right': f('Space inside the element, on the right.', 'Breathing room right of the content.'),
  'padding-bottom': f('Space inside the element, at the bottom.', 'Breathing room below the content.'),
  'padding-left': f('Space inside the element, on the left.', 'Breathing room left of the content.'),
  'padding-inline': f('Space inside on the left and right.', 'A handy shortcut for side padding.'),
  'padding-block': f('Space inside at the top and bottom.', 'A handy shortcut for vertical padding.'),
  margin: f('Space outside an element, pushing neighbours away.', 'margin: 0 auto centers a fixed-width block horizontally.'),
  'margin-top': f('Space outside the element, above it.', 'Pushes it away from what\'s above.'),
  'margin-right': f('Space outside the element, on the right.', 'Pushes neighbours away on the right.'),
  'margin-bottom': f('Space outside the element, below it.', 'Pushes what comes next further down.'),
  'margin-left': f('Space outside the element, on the left.', 'margin-left: auto pushes a flex item all the way right.'),
  'margin-inline': f('Space outside on the left and right.', 'margin-inline: auto centers a block.'),
  'margin-block': f('Space outside, top and bottom.', 'Separates blocks vertically.'),
  color: f('The text colour.', 'Keep enough contrast with the background so everyone can read it.'),
  background: f('The background: colour, image or gradient.', 'A shorthand that can set several background settings at once.'),
  'background-color': f('The background colour.', 'Makes sections or the navbar stand out.'),
  'background-image': f('An image or gradient behind the content.', 'url(photo.jpg) or linear-gradient(…).'),
  'background-size': f('How big the background image is.', 'cover fills the whole box without stretching.'),
  'background-position': f('Where the background image sits.', 'center keeps the important part visible.'),
  'background-repeat': f('Whether the background image tiles.', 'no-repeat shows it once.'),
  opacity: f('How see-through the element is, from 0 to 1.', '0.5 is half transparent. Great for fade effects.'),
  'font-size': f('How big the text is.', 'rem units scale with the visitor\'s browser settings, which helps accessibility.'),
  'font-family': f('Which typeface to use.', 'List backups, ending with a generic family like sans-serif, in case a font is missing.'),
  'font-weight': f('How bold the text is.', '400 is normal, 700 is bold.'),
  'font-style': f('Italic or normal text.', 'Use it for style; use <em> for meaning.'),
  'line-height': f('The height of each line of text.', 'About 1.5 makes paragraphs comfortable to read.'),
  'letter-spacing': f('Space between letters.', 'A little extra on uppercase headings looks polished.'),
  'text-align': f('How text lines up: left, center, right.', 'Center for short headings; left for paragraphs (easier to read).'),
  'text-decoration': f('Lines on text, like underlines.', 'text-decoration: none removes the default underline from links.'),
  'text-transform': f('Changes letter case.', 'uppercase turns "home" into "HOME" without retyping.'),
  'white-space': f('How spaces and line breaks are handled.', 'nowrap keeps text on one line.'),
  'text-overflow': f('What to show when text is cut off.', 'ellipsis adds "…".'),
  'list-style': f('The bullet style of a list.', 'list-style: none removes bullets, common for navbar lists.'),
  'list-style-type': f('The kind of bullet or number.', 'none removes bullets.'),
  border: f('A line around the element.', 'Shorthand for width, style and colour, e.g. 1px solid #ddd.'),
  'border-top': f('A line along the top.', 'Shorthand: width style colour.'),
  'border-bottom': f('A line along the bottom.', 'Often used to underline navbars or headers.'),
  'border-left': f('A line along the left side.', 'Great for highlighting quotes or active menu items.'),
  'border-right': f('A line along the right side.', 'Separates columns.'),
  'border-color': f('The colour of the border.', 'Match it to your design\'s colours.'),
  'border-width': f('How thick the border is.', 'Usually 1px or 2px.'),
  'border-style': f('The border pattern: solid, dashed, dotted.', 'Without a style, a border won\'t show at all.'),
  'border-radius': f('Rounds the corners.', 'Small values soften cards; 50% makes circles; 999px makes pills.'),
  'box-shadow': f('A shadow around the element.', 'Soft shadows lift cards off the page.'),
  'text-shadow': f('A shadow behind text.', 'Use lightly; it can hurt readability.'),
  outline: f('A line outside the border, often for keyboard focus.', 'Never remove focus outlines without replacing them; keyboard users need them.'),
  width: f('How wide the element is.', 'Prefer max-width so layouts can still shrink on phones.'),
  height: f('How tall the element is.', 'Usually let content decide; fixed heights cause overflowing text.'),
  'max-width': f('The widest the element may get.', 'Keeps lines of text readable on big screens and lets the box shrink on phones.'),
  'min-width': f('The narrowest the element may get.', 'Stops buttons from getting squashed.'),
  'max-height': f('The tallest the element may get.', 'Combine with overflow to make scrollable areas.'),
  'min-height': f('The shortest the element may get.', 'min-height: 100vh makes a section fill the screen.'),
  'aspect-ratio': f('Keeps width and height in proportion.', 'aspect-ratio: 16 / 9 for video-shaped boxes.'),
  'object-fit': f('How an image fills its box.', 'cover fills it without stretching (some edges get cropped).'),
  'box-sizing': f('Whether width includes padding and border.', 'border-box makes sizes predictable, so almost every site sets it.'),
  overflow: f('What happens when content is too big for its box.', 'hidden clips it; auto adds scrollbars when needed.'),
  position: f('How the element is placed: static, relative, absolute, fixed or sticky.', 'sticky keeps a navbar visible while scrolling; absolute places things exactly inside a relative parent.'),
  top: f('Distance from the top, for positioned elements.', 'Works with position relative, absolute, fixed or sticky.'),
  right: f('Distance from the right, for positioned elements.', 'Works with position relative, absolute, fixed or sticky.'),
  bottom: f('Distance from the bottom, for positioned elements.', 'Works with position relative, absolute, fixed or sticky.'),
  left: f('Distance from the left, for positioned elements.', 'Works with position relative, absolute, fixed or sticky.'),
  inset: f('Shortcut for top, right, bottom and left.', 'inset: 0 stretches an absolute element over its parent.'),
  'z-index': f('Which elements sit on top when they overlap.', 'Higher numbers come to the front. Only works on positioned elements.'),
  cursor: f('The mouse pointer shape.', 'cursor: pointer shows a hand, telling people "you can click this".'),
  transition: f('Animates changes smoothly.', 'transition: color 0.2s makes a hover colour fade instead of snapping.'),
  transform: f('Moves, rotates or scales the element visually.', 'Cheap to animate, so it keeps animations smooth.'),
  animation: f('Runs a keyframe animation.', 'Use @keyframes to describe the steps.'),
  visibility: f('Shows or hides the element but keeps its space.', 'Unlike display: none, the empty space stays.'),
  filter: f('Visual effects like blur or grayscale.', 'filter: blur(4px) softens backgrounds.'),
  'pointer-events': f('Whether the element reacts to the mouse.', 'none lets clicks pass through.'),
  'scroll-behavior': f('How the page scrolls to anchors.', 'smooth glides to #sections instead of jumping.'),
  content: f('Generated text for ::before and ::after.', 'Adds decorations without changing the HTML.'),
  'user-select': f('Whether text can be selected.', 'Leave it on for real text.'),
  'vertical-align': f('Vertical alignment of inline items or table cells.', 'middle lines icons up with text.'),
  float: f('Old way to put things side by side.', 'Today we use flexbox or grid instead.'),
  clear: f('Moves an element below floated ones.', 'Only needed with floats.'),
  resize: f('Whether the user can resize the element.', 'Often used on textareas.'),
  'accent-color': f('Brand colour for checkboxes and radio buttons.', 'One line to theme form controls.'),
  'font': f('Shorthand for font settings.', 'e.g. 16px/1.5 sans-serif sets size, line height and family.'),
};

export const CSS_PROPERTY_NAMES = new Set([
  ...Object.keys(CSS_PROPS),
  'justify-items', 'justify-self', 'place-content', 'place-self', 'order', 'grid-area', 'grid-auto-flow', 'grid-auto-rows', 'grid-auto-columns',
  'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'grid-template', 'grid',
  'background-attachment', 'background-clip', 'background-origin', 'background-blend-mode',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
  'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'border-top-width', 'border-bottom-width',
  'border-left-width', 'border-right-width', 'border-top-style', 'border-bottom-style', 'border-collapse', 'border-spacing', 'border-image',
  'outline-offset', 'outline-color', 'outline-width', 'outline-style', 'overflow-x', 'overflow-y', 'overflow-wrap', 'word-break', 'word-wrap',
  'word-spacing', 'text-indent', 'text-wrap', 'hyphens', 'tab-size', 'direction', 'writing-mode', 'font-variant', 'font-stretch',
  'font-display', 'src', 'unicode-range', 'list-style-position', 'list-style-image', 'quotes', 'counter-reset', 'counter-increment',
  'transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay', 'transform-origin', 'perspective',
  'animation-name', 'animation-duration', 'animation-delay', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode',
  'animation-timing-function', 'animation-play-state', 'backdrop-filter', 'mix-blend-mode', 'isolation', 'clip-path', 'mask',
  'will-change', 'contain', 'container', 'container-type', 'container-name', 'scroll-margin-top', 'scroll-padding-top', 'scroll-snap-type',
  'scroll-snap-align', 'overscroll-behavior', 'touch-action', 'caret-color', 'appearance', 'table-layout', 'caption-side', 'empty-cells',
  'columns', 'column-count', 'column-width', 'column-rule', 'object-position', 'image-rendering', 'text-decoration-color',
  'text-decoration-thickness', 'text-underline-offset', 'text-decoration-line', 'text-decoration-style', 'margin-inline-start',
  'margin-inline-end', 'padding-inline-start', 'padding-inline-end', 'inset-inline', 'inset-block', 'block-size', 'inline-size',
  'max-inline-size', 'min-block-size', 'rotate', 'scale', 'translate', 'fill', 'stroke', 'stroke-width', 'color-scheme', 'zoom',
]);

export const CSS_VALUES: Record<string, Fact> = {
  flex: f('Makes the element a flex container.', 'Its children line up in a row and can be spaced and aligned easily.'),
  grid: f('Makes the element a grid container.', 'Great for two-dimensional layouts: rows and columns at once.'),
  block: f('Takes the full width and starts on a new line.', 'Default for div, p, h1 and friends.'),
  'inline-block': f('Sits in a line of text but accepts width, height and padding.', 'Useful for buttons inside text.'),
  inline: f('Sits inside a line of text, like a word.', 'Width and height are ignored.'),
  'space-between': f('Puts all leftover space between items.', 'First item hugs the left edge, last hugs the right.'),
  'space-around': f('Equal space around every item.', 'Edges get half the space of the gaps.'),
  'space-evenly': f('Exactly equal space everywhere, edges included.', 'Very even look.'),
  center: f('Centers things.', 'With justify-content along the row, with align-items across it.'),
  'flex-start': f('Packs items at the start.', 'Left side for a normal row.'),
  'flex-end': f('Packs items at the end.', 'Right side for a normal row.'),
  none: f('Turns a feature off.', 'display: none hides an element; text-decoration: none removes underlines.'),
  auto: f('Lets the browser decide.', 'margin: auto can center blocks or push flex items apart.'),
  relative: f('Positioned relative to its normal place.', 'Also makes it the anchor for absolute children.'),
  absolute: f('Taken out of the flow and placed exactly.', 'Placed inside the nearest positioned parent.'),
  fixed: f('Fixed to the screen, even while scrolling.', 'Used for floating buttons and some headers.'),
  sticky: f('Scrolls normally, then sticks at a set position.', 'Perfect for navbars: add top: 0.'),
  column: f('Stacks flex items vertically.', 'Often used on phones.'),
  row: f('Lines flex items up horizontally.', 'The default flex direction.'),
  wrap: f('Lets items wrap onto new lines.', 'Card grids flow nicely on small screens.'),
  pointer: f('The hand cursor.', 'Tells people something is clickable.'),
  bold: f('Bold text.', 'Same as font-weight 700.'),
  uppercase: f('ALL CAPITALS.', 'Without retyping the text.'),
  hidden: f('Clips or hides.', 'overflow: hidden cuts off anything sticking out.'),
  'border-box': f('Width includes padding and border.', 'Makes sizes predictable.'),
  cover: f('Fills the whole box, cropping edges if needed.', 'Images never stretch.'),
  solid: f('A continuous line.', 'The most common border style.'),
};

/** Allowed keyword values for properties where typos are common. */
export const KEYWORD_VALUES: Record<string, string[]> = {
  display: ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'none', 'contents', 'flow-root', 'table', 'table-cell', 'table-row', 'list-item'],
  'justify-content': ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly', 'start', 'end', 'left', 'right', 'normal', 'stretch'],
  'align-items': ['flex-start', 'flex-end', 'center', 'baseline', 'stretch', 'start', 'end', 'normal', 'self-start', 'self-end'],
  'align-self': ['auto', 'flex-start', 'flex-end', 'center', 'baseline', 'stretch', 'start', 'end'],
  'align-content': ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly', 'stretch', 'start', 'end', 'normal'],
  'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
  'flex-wrap': ['nowrap', 'wrap', 'wrap-reverse'],
  position: ['static', 'relative', 'absolute', 'fixed', 'sticky'],
  'text-align': ['left', 'right', 'center', 'justify', 'start', 'end'],
  'text-transform': ['none', 'uppercase', 'lowercase', 'capitalize'],
  'font-style': ['normal', 'italic', 'oblique'],
  visibility: ['visible', 'hidden', 'collapse'],
  overflow: ['visible', 'hidden', 'scroll', 'auto', 'clip'],
  'box-sizing': ['content-box', 'border-box'],
  'border-style': ['none', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset', 'hidden'],
  'white-space': ['normal', 'nowrap', 'pre', 'pre-wrap', 'pre-line', 'break-spaces'],
  'object-fit': ['fill', 'contain', 'cover', 'none', 'scale-down'],
  cursor: ['auto', 'default', 'pointer', 'text', 'move', 'not-allowed', 'grab', 'grabbing', 'wait', 'help', 'crosshair', 'progress', 'none', 'zoom-in', 'zoom-out'],
};

export const LENGTH_PROPS = new Set([
  'width', 'height', 'max-width', 'min-width', 'max-height', 'min-height', 'padding', 'padding-top', 'padding-right', 'padding-bottom',
  'padding-left', 'padding-inline', 'padding-block', 'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline',
  'margin-block', 'font-size', 'gap', 'row-gap', 'column-gap', 'top', 'right', 'bottom', 'left', 'inset', 'border-radius', 'border-width',
  'letter-spacing', 'flex-basis', 'outline-offset', 'text-indent', 'word-spacing',
]);

export const COLOR_PROPS = new Set(['color', 'background-color', 'border-color', 'outline-color', 'text-decoration-color', 'caret-color', 'accent-color', 'fill', 'stroke']);

export const NAMED_COLORS = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse ' +
    'chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta ' +
    'darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet ' +
    'deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray grey ' +
    'green greenyellow honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral ' +
    'lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray ' +
    'lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple ' +
    'mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite ' +
    'navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink ' +
    'plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue ' +
    'slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen ' +
    'transparent currentcolor inherit initial unset revert'
  ).split(' '),
);

/** Smallest number of single-letter edits between two words. */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i]![j] = Math.min(dp[i]![j]!, dp[i - 2]![j - 2]! + 1);
    }
  }
  return dp[a.length]![b.length]!;
}

/** The closest known word, if it's a plausible typo. */
export function suggest(word: string, known: Iterable<string>): string | undefined {
  const w = word.toLowerCase();
  let best: string | undefined;
  let bestD = Infinity;
  for (const k of known) {
    const d = editDistance(w, k);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  const limit = w.length <= 3 ? 1 : w.length <= 6 ? 2 : 3;
  return bestD > 0 && bestD <= limit ? best : undefined;
}

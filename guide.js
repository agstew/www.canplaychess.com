const guideSections = [
  {
    title: "A place for your next move",
    image: "assets/play-together.png",
    paragraphs: [
      "Chess has room for many kinds of players. Some people enjoy a quiet game across a kitchen table. Others like to solve a difficult position or challenge a computer. You do not need a title, an expensive set, or years of experience to begin. All you need is a little curiosity and the willingness to make a move, see what happens, and try again.",
      "Can Play Chess brings those experiences together in one welcoming place. Share a device with a friend for a local game, or choose Stockfish when you want a computer opponent. The board highlights available moves when you select a piece, making it easier to understand your choices. The move list helps you follow the game, and undo lets you revisit a decision.",
      "The goal is not to make every game perfect. Chess is a conversation between two sides, and each position offers a new question. Take your time, experiment respectfully, and celebrate the ideas you discover along the way. Whether today is your first game or your thousandth, there is always something worth exploring."
    ]
  },
  {
    title: "Meet the board",
    id: "guide-board",
    category: "openings",
    image: "assets/chess-board.png",
    paragraphs: [
      "A chessboard has sixty-four squares arranged in eight rows and eight columns. The light and dark squares alternate, and the board is placed so each player has a light square at the right-hand corner nearest them. The columns are called files and are labeled a through h. The rows are called ranks and are numbered one through eight.",
      "Each square has an address made from its file and rank. For example, e4 is the square where the e-file meets the fourth rank. These addresses make it possible to describe a move without pointing at the board. On this site, a square’s address is also part of its accessible label, along with the color and type of any piece on it.",
      "White starts from the first and second ranks, while Black begins on the seventh and eighth. White moves first, and the players alternate turns. A move usually transfers one piece to a new square; capturing replaces an opposing piece on its square. You cannot move onto a square occupied by one of your own pieces, and you must never leave your king in check."
    ]
  },
  {
    title: "How the pieces move",
    id: "guide-pieces",
    category: "openings",
    image: "assets/pieces/knight.png",
    paragraphs: [
      "Each player starts with a king, a queen, two rooks, two bishops, two knights, and eight pawns. Rooks travel any number of clear squares along a rank or file. Bishops travel any number of clear squares diagonally. The queen combines the movement of a rook and a bishop, making her a powerful long-range piece. None of these pieces may pass through another piece.",
      "The knight moves in an L shape: two squares in one direction and one square at a right angle. It is the only piece that can jump over others. The king normally moves one square in any direction, but it may not move to a square attacked by an opposing piece. Keeping the king safe is more important than collecting material.",
      "Pawns move forward one square when the destination is empty. From their starting rank, they may move forward two clear squares. They capture one square diagonally forward instead of moving straight ahead. A pawn that reaches the farthest rank promotes to a queen, rook, bishop, or knight. Promotion can completely change a position, so watch passed pawns carefully."
    ]
  },
  {
    title: "Check, checkmate, and draws",
    id: "guide-checkmate",
    category: "tactics",
    image: "assets/pieces/king.png",
    paragraphs: [
      "A king is in check when an opposing piece attacks its square. The player in check must respond immediately. Depending on the position, the king may move to safety, the attacking piece may be captured, or another piece may block the attack. A knight’s attack cannot be blocked because the knight jumps rather than traveling along a line.",
      "Checkmate occurs when the king is in check and no legal response removes the threat. The player delivering checkmate wins. It is useful to practice recognizing attacks on the king before looking for checkmate: find the checking piece, identify its line of attack, and test every possible escape. A threatened king may have fewer safe squares than it first appears to have.",
      "A stalemate occurs when the player to move is not in check but has no legal move. That game is a draw. Other draw rules exist in chess, including draws involving repetition, insufficient material, and move-count limits. Different interfaces may handle draw claims differently, so players should agree on applicable rules when playing a formal game. A draw can be an excellent result after a difficult defense."
    ]
  },
  {
    title: "Special moves to remember",
    id: "guide-special-moves",
    category: "openings",
    image: "assets/pieces/rook.png",
    paragraphs: [
      "Castling is a special move involving the king and a rook. The king moves two squares toward the rook, and that rook moves to the square the king crossed. Castling is allowed only if the king and the chosen rook have not previously moved, the squares between them are empty, and the king is not in check, does not cross an attacked square, and does not finish in check.",
      "En passant is a special pawn capture that can occur immediately after an opposing pawn advances two squares from its starting rank and lands beside your pawn. Your pawn may capture it as though it had advanced only one square. The opportunity exists only on the very next move. If you choose another move first, the opportunity disappears.",
      "Promotion is mandatory when a pawn reaches the opposite end of the board. A queen is a common choice, but it is not the only choice. Promoting to a knight can give a useful check, and occasionally a rook or bishop avoids a stalemate. On this board, a promotion dialog lets you choose the piece instead of making that decision for you."
    ]
  },
  {
    title: "Your first opening ideas",
    id: "guide-openings",
    category: "openings",
    image: "assets/opening.png",
    paragraphs: [
      "The opening is the early phase of a game, when pieces leave their starting squares and both sides prepare for the middlegame. You do not need to memorize a long sequence to play a sensible opening. Begin by considering the center, developing your pieces, and keeping your king safe. A move is especially useful when it helps more than one of those goals.",
      "Central pawns can give your pieces room and influence important squares. Knights and bishops usually become more useful when they move away from their original positions. Try to avoid bringing your queen out too early if the opponent can gain time by attacking her with developing pieces. Castling is often a practical way to shelter your king and connect your rooks.",
      "These are principles rather than rigid laws. Every position has its own details, and a forcing move may deserve attention even when it breaks a general guideline. Instead of asking only whether a move looks natural, ask what it threatens, what your opponent can do in reply, and whether a piece will be left undefended."
    ]
  },
  {
    title: "Look before you move",
    id: "guide-safety",
    category: "tactics",
    image: "assets/position-check.svg",
    paragraphs: [
      "A simple thinking routine can improve both confidence and accuracy. First, ask what changed after your opponent’s last move. Did a piece become attacked? Is a check possible? Was a line opened toward your king? Looking at the opponent’s idea before choosing your own move prevents many avoidable surprises.",
      "Next, examine forcing moves: checks, captures, and direct threats. Consider them for both sides, not only for yourself. A capture that looks free may allow a counterattack, while a quiet defensive move may remove the opponent’s strongest idea. If several candidate moves look reasonable, compare the positions that result after a realistic reply.",
      "Before committing, perform a final safety check. Is your destination square protected or attacked? Does the piece you are moving currently defend something important? Can your opponent respond with check? You do not need to calculate every possibility. Even a brief, consistent review can turn a rushed game into a more thoughtful and enjoyable one."
    ]
  },
  {
    title: "Understand piece value",
    id: "guide-piece-value",
    category: "strategy",
    image: "assets/pieces/queen.png",
    paragraphs: [
      "Players often use approximate point values when comparing exchanges: a pawn is worth about one point, a knight or bishop about three, a rook about five, and a queen about nine. These numbers are a guide, not a law. The king is not assigned an ordinary exchange value because losing it ends the game.",
      "A piece’s actual strength depends on the position. A bishop with open diagonals may be more active than a knight with few useful squares. A knight in a protected central outpost can be extremely strong, particularly when opposing pawns cannot chase it away. Rooks often become more valuable on open files or when they work together.",
      "Material is only one part of the picture. King safety, activity, pawn structure, space, and immediate threats also matter. Giving up material can be correct if it creates a decisive attack or prevents checkmate, but a sacrifice needs a reason. When evaluating a trade, look at the position after the exchange rather than counting points alone."
    ]
  },
  {
    title: "Discover useful tactics",
    id: "guide-tactics",
    category: "tactics",
    image: "assets/tactics.svg",
    paragraphs: [
      "A tactic is a short sequence that takes advantage of a concrete opportunity. A fork attacks two or more targets at once. Knights are famous for forks because their unusual movement can threaten a king and a valuable piece from the same square, but pawns, queens, and other pieces can fork too.",
      "A pin makes moving a piece difficult or impossible because something more valuable stands behind it. If the piece behind is the king, moving the pinned piece would expose the king to attack and is illegal. A skewer works in the opposite order: a valuable piece is attacked first, and a less valuable target behind it may be captured after it moves.",
      "Discovered attacks happen when one piece moves away and reveals an attack by a piece behind it. Deflection, removal of a defender, and back-rank threats are other common themes. You do not need to remember every name to benefit. Notice pieces that are loose, overloaded, aligned on the same line, or protecting the king; those details often reveal tactical possibilities."
    ]
  },
  {
    title: "Making plans in the middlegame",
    id: "guide-planning",
    category: "strategy",
    image: "assets/pieces/bishop.png",
    paragraphs: [
      "Once the pieces are developed, the middlegame often asks a broader question: what should each side try to achieve? A useful plan starts with the position itself. Look for weaknesses, open lines, safe squares for your pieces, and targets that can be attacked more than once. Also identify your opponent’s likely plan so you are not solving only half the problem.",
      "A plan can be modest. You might improve your least active piece, place a rook on an open file, defend a vulnerable pawn, or exchange an opponent’s powerful attacker. If the center is closed, you may have time to maneuver. If the center is open, piece activity and king safety can become urgent.",
      "Plans should remain flexible. A move by your opponent may create a new opportunity or make your original idea impractical. Review your candidate move for immediate tactics before following a long-term plan. Good planning and careful calculation support one another: the plan gives your moves direction, while calculation checks that the next step works."
    ]
  },
  {
    title: "Pawns and their patterns",
    id: "guide-pawns",
    category: "strategy",
    image: "assets/pieces/pawn.png",
    paragraphs: [
      "Pawns are the smallest pieces, but their structure shapes the whole board. Because a pawn cannot move backward, a pawn move makes a lasting change. Advancing can gain space, open a line, or challenge an opposing pawn; it can also leave a square behind that an opponent can use. Think about both effects before pushing.",
      "A passed pawn has no opposing pawn on its file or adjacent files that can stop its advance. Passed pawns become particularly important as other pieces disappear. Connected pawns can often support one another, while isolated pawns have no friendly pawn on an adjacent file to help them. Doubled pawns share a file; they may be weak, although they can also open a useful file or control important squares.",
      "Pawn structures are not automatically good or bad. The surrounding pieces and available plans determine their value. An isolated pawn may offer active piece play; a protected passed pawn may restrict the opponent even if it cannot promote immediately. Learn to describe the structure first, then decide what each side can do with it."
    ]
  },
  {
    title: "A friendly introduction to endgames",
    id: "guide-endgames",
    category: "endgame",
    image: "assets/endgame.png",
    paragraphs: [
      "The endgame begins when much of the material has been exchanged and the remaining pieces often have more room. Kings become active participants rather than pieces that must always hide. In many simple positions, bringing the king toward the center or supporting a passed pawn is essential. As always, avoid moving into check.",
      "Practice basic checkmates with a king and queen against a king, and with a king and rook against a king. The stronger side uses its pieces together to restrict the opposing king before delivering checkmate. A queen or rook alone cannot force mate while its own king remains far away, so coordination matters.",
      "Pawn endgames reward careful counting. Ask whether a pawn can advance safely, whether a king can stop it, and which side moves first. Opposition is one useful idea: kings facing each other with one square between them can influence who must give way. Small details matter, so check the exact position instead of relying on a slogan."
    ]
  },
  {
    title: "Play a friend on one device",
    image: "assets/play-together.png",
    paragraphs: [
      "Select Two players in the game mode menu to share the board. White moves first; select a piece and then choose a highlighted destination. Pass the device to the other player after your move, or sit together where both players can see the screen. The status panel shows whose turn it is and alerts you when a king is in check.",
      "The move list records the progress of the game. If you make an accidental move and both players agree, use Undo to return to the previous position. New game resets the board. Changing the mode also begins a fresh game, so finish or note your current position before switching.",
      "A good game is more than a result. Agree on any time limit beforehand, be considerate when a player is learning, and discuss interesting moments after the game rather than interrupting a turn. Chess is a wonderful way to share a challenge across generations, experience levels, and playing styles."
    ]
  },
  {
    title: "Challenge Stockfish",
    image: "assets/play-stockfish.svg",
    paragraphs: [
      "Stockfish is an open-source chess engine that calculates candidate moves and evaluates positions. Choose Play Stockfish to play White against the computer as Black. After you move, the engine considers the position and makes its reply. A thinking message appears while the engine works, and the board prevents a player from moving Black’s pieces during the computer’s turn.",
      "The bundled engine runs in a browser worker. That means the calculation happens on your device rather than sending your moves to a remote chess engine. The first move may take a little longer while the engine files load. If the engine cannot start, the interface reports the problem and offers a retry instead of pretending that a move was made.",
      "An engine is a useful practice partner, but a strong computer can be challenging. Try focusing on one goal at a time: develop every piece, avoid leaving pieces undefended, or reach an endgame. After a game, return to a moment that surprised you and consider what both sides were threatening. Improvement comes from reflection, not from winning every game."
    ]
  },
  {
    title: "Check a position",
    image: "assets/position-check.svg",
    paragraphs: [
      "The Check position control asks the Python chess service to replay the moves from the starting position and describe the result. It reports the side to move, the number of legal moves, whether the king is in check, and the position’s game status. This is separate from Stockfish’s search: it verifies the game state rather than recommending a best move.",
      "A legal-move count is informative but does not measure who is winning. A side with many available moves can still face a serious threat, while a side with only one legal reply may have a strong continuation. Use the result as a way to understand the rules and confirm the current position, then look at the board for context.",
      "The position service requires the Express application and its Python dependency to be running. If the service is unavailable, the page displays an error. Local two-player play and the in-browser Stockfish opponent are available without an account. Signing in lets you save your private profile and appearance preferences; guest games use the default preferences."
    ]
  },
  {
    title: "Build a practice routine",
    image: "assets/practice.svg",
    paragraphs: [
      "Short, regular sessions are often easier to sustain than occasional marathon study. You might begin by reviewing how each piece moves, play a game without rushing, and then choose one moment to examine. Write down what you expected, what actually happened, and one question you want to explore next time.",
      "A balanced routine can include tactics, practical games, and simple endgames. When solving a puzzle, try to understand why alternative moves fail instead of guessing the first check. In a game, use a short safety checklist before moving. In an endgame, set up a small position and try it from both sides.",
      "Progress is not always visible in a single result. You may notice that you spot more threats, use more of your pieces, or recover from mistakes with greater confidence. Those are meaningful improvements. Keep goals specific and achievable, and leave room for the pleasure of simply playing."
    ]
  },
  {
    title: "Learning from a finished game",
    image: "assets/review-game.svg",
    paragraphs: [
      "After a game, start by recalling what you and your opponent were trying to do. Identify one or two important decisions: perhaps a pawn advance changed the center, a piece became trapped, or a king came under attack. Ask what alternatives were available and what you overlooked at the time.",
      "Reviewing with another player can be especially helpful. Take turns explaining your thinking without assigning blame. A move that seemed obvious to one person may reveal an interesting idea to the other. If a disagreement arises, return to the position and test a few concrete continuations rather than relying only on general principles.",
      "The purpose of analysis is to find useful lessons, not to judge yourself. Everyone misses moves, including experienced players. Choose a lesson you can use in your next game, such as checking for a loose piece or bringing your king into the endgame. One clear idea is often more valuable than a long list of mistakes."
    ]
  },
  {
    title: "Accounts and a welcoming community",
    image: "assets/chess-together.svg",
    paragraphs: [
      "An account gives you a way to sign in to the site. Registration requires an email address and a password, and the password-reset flow sends a time-limited link to the address provided when email delivery is configured. During local development, email is intended for a local mail testing service rather than ordinary inbox delivery.",
      "The administrator dashboard is restricted to accounts explicitly provisioned as administrators. Ordinary registration does not grant administrator access. The dashboard lists account details for site administration; it is not a public directory. Keep passwords private, use a unique password for this site, and sign out when you finish on a shared device.",
      "A welcoming chess community makes space for questions and different experience levels. Treat your opponent with patience, protect personal information, and remember that a beginner’s question is an opportunity to share something useful. Chess can be competitive and kind at the same time. We want every visitor to feel comfortable returning to the board."
    ]
  }
];

const guide = document.getElementById("chess-guide");
for (const section of guideSections) {
  const article = document.createElement("article");
  if (section.id) {
    article.id = section.id;
    article.tabIndex = -1;
  }
  article.className = "guide-card";
  const picture = document.createElement("div");
  picture.className = "guide-picture";
  const image = document.createElement("img");
  image.src = section.image;
  image.alt = "";
  image.loading = "lazy";
  image.width = 400;
  image.height = 240;
  picture.appendChild(image);
  article.appendChild(picture);
  const heading = document.createElement("h3");
  heading.textContent = section.title;
  article.appendChild(heading);
  for (const text of section.paragraphs) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    article.appendChild(paragraph);
  }
  guide.appendChild(article);
}

const courseCategories = [...document.querySelectorAll("[data-course-category]")];
const courseCards = document.getElementById("course-cards");
const courseContinue = document.getElementById("course-continue");

function renderCourseTopics(category) {
  for (const button of courseCategories) {
    button.setAttribute("aria-pressed", String(button.dataset.courseCategory === category));
  }
  courseCards.replaceChildren();
  const topics = guideSections.filter(section => section.category === category);
  for (const [index, topic] of topics.entries()) {
    const card = document.createElement("label");
    card.className = "course-card";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "course-topic";
    input.value = topic.id;
    input.checked = index === 0;
    input.addEventListener("change", () => { courseContinue.href = `#${topic.id}`; });
    const title = document.createElement("span");
    title.textContent = topic.title;
    const image = document.createElement("img");
    image.src = topic.image;
    image.alt = "";
    image.loading = "lazy";
    image.width = 400;
    image.height = 240;
    card.append(input, title, image);
    courseCards.appendChild(card);
  }
  courseContinue.href = `#${topics[0].id}`;
}

for (const button of courseCategories) {
  button.addEventListener("click", () => renderCourseTopics(button.dataset.courseCategory));
}
renderCourseTopics("openings");

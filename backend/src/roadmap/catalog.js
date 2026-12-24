// Original learning paths. Stable step IDs allow progress and review evidence to survive UI changes.
// Resources are links to public documentation/practice; no external accounts or API keys required.
const lc = (slug, title, difficulty = 'Medium') => ({ title, url: 'https://leetcode.com/problems/' + slug + '/', difficulty, platform: 'LeetCode' });
const cf = (contest, letter, title) => ({ title, url: 'https://codeforces.com/problemset/problem/' + contest + '/' + letter, difficulty: 'Unrated', platform: 'Codeforces' });
const doc = (label, url) => ({ label, url });
const mdn = doc('MDN Learn web development', 'https://developer.mozilla.org/en-US/docs/Learn_web_development');
const cp = doc('CP Algorithms', 'https://cp-algorithms.com/');
const dsa = doc('Open Data Structures', 'https://opendatastructures.org/');
function step(id, title, phase, minutes, tags, task, resources = [], problems = [], level = 0) {
    return { id, title, phase, minutes, tags, task, resources, problems, level };
}
const dsaSteps = [
    step('foundations', 'Complexity & foundations', 'Foundations', 60, ['math', 'simulation'], 'Explain time and space complexity; compare linear and logarithmic search.', [dsa], [lc('binary-search', 'Binary Search', 'Easy')]),
    step('arrays', 'Arrays & hashing', 'Foundations', 120, ['array', 'hash table'], 'Use frequency maps and prefix sums to solve lookup and range problems.', [dsa], [lc('two-sum', 'Two Sum', 'Easy'), lc('product-of-array-except-self', 'Product of Array Except Self')]),
    step('strings', 'Strings & two pointers', 'Foundations', 90, ['string', 'two pointers'], 'Recognize matching, palindromes and in-place two-pointer patterns.', [dsa], [lc('valid-palindrome', 'Valid Palindrome', 'Easy'), lc('3sum', '3Sum')]),
    step('window', 'Sliding window & prefix sums', 'Core patterns', 120, ['sliding window', 'prefix sum'], 'Explain fixed and variable windows before implementing both.', [cp], [lc('longest-substring-without-repeating-characters', 'Longest Substring Without Repeating Characters'), lc('subarray-sum-equals-k', 'Subarray Sum Equals K')]),
    step('search', 'Binary search & sorting', 'Core patterns', 100, ['binary search', 'sorting'], 'Write lower-bound search and handle duplicate values and sorted ranges.', [cp], [lc('search-in-rotated-sorted-array', 'Search in Rotated Sorted Array'), lc('find-minimum-in-rotated-sorted-array', 'Find Minimum in Rotated Sorted Array')]),
    step('linked', 'Linked lists', 'Core patterns', 90, ['linked list'], 'Implement reversal, fast/slow pointers and merging.', [dsa], [lc('reverse-linked-list', 'Reverse Linked List', 'Easy'), lc('linked-list-cycle', 'Linked List Cycle', 'Easy')]),
    step('stack', 'Stacks & queues', 'Core patterns', 100, ['stack', 'queue', 'monotonic stack'], 'Implement a stack and explain how a monotonic stack removes redundant work.', [dsa], [lc('valid-parentheses', 'Valid Parentheses', 'Easy'), lc('daily-temperatures', 'Daily Temperatures')]),
    step('recursion', 'Recursion & backtracking', 'Core patterns', 120, ['recursion', 'backtracking'], 'Trace base cases and enumerate combinations with backtracking.', [cp], [lc('subsets', 'Subsets'), lc('combination-sum', 'Combination Sum')]),
    step('trees', 'Trees & BSTs', 'Advanced structures', 150, ['tree', 'binary tree', 'binary search tree'], 'Implement preorder, inorder, level-order and validate a BST.', [dsa], [lc('maximum-depth-of-binary-tree', 'Maximum Depth of Binary Tree', 'Easy'), lc('validate-binary-search-tree', 'Validate Binary Search Tree')]),
    step('heap', 'Heaps & priority queues', 'Advanced structures', 100, ['heap (priority queue)', 'heap'], 'Select top-k elements and explain heap invariants.', [dsa], [lc('kth-largest-element-in-an-array', 'Kth Largest Element in an Array'), lc('top-k-frequent-elements', 'Top K Frequent Elements')]),
    step('graphs', 'Graphs & traversal', 'Advanced structures', 150, ['graph', 'depth-first search', 'breadth-first search', 'dfs and similar'], 'Model edges, traverse connected components and detect cycles.', [cp], [lc('number-of-islands', 'Number of Islands'), lc('course-schedule', 'Course Schedule')]),
    step('greedy', 'Greedy & intervals', 'Advanced structures', 120, ['greedy', 'sorting'], 'Explain why a local choice works; identify counterexamples.', [cp], [lc('merge-intervals', 'Merge Intervals'), lc('jump-game', 'Jump Game')]),
    step('dp', 'Dynamic programming', 'Advanced structures', 180, ['dynamic programming', 'dp'], 'Derive recurrence, base cases, state and space optimization.', [cp], [lc('coin-change', 'Coin Change'), lc('longest-increasing-subsequence', 'Longest Increasing Subsequence')]),
    step('advanced', 'Advanced graph & DP practice', 'Mastery', 180, ['graph', 'dynamic programming'], 'Compare shortest-path algorithms and solve a DP problem under time limits.', [cp], [lc('network-delay-time', 'Network Delay Time'), lc('edit-distance', 'Edit Distance')], 1),
    step('mock', 'Interview simulation', 'Mastery', 120, ['array', 'graph', 'dynamic programming'], 'Complete a timed mixed set, then document mistakes and alternative solutions.', [doc('LeetCode problemset', 'https://leetcode.com/problemset/')], [], 0)
];
const cpSteps = [
    step('implementation', 'Implementation & STL', 'Foundations', 90, ['implementation', 'math'], 'Practice parsing, loops and standard containers under contest constraints.', [doc('Codeforces problemset', 'https://codeforces.com/problemset')], [cf(4, 'A', 'Watermelon'), cf(71, 'A', 'Way Too Long Words')]),
    step('math', 'Math & number theory', 'Foundations', 120, ['math', 'number theory'], 'Implement GCD, sieve and modular exponentiation; explain overflow precautions.', [cp], [cf(230, 'B', 'T-primes')]),
    step('sort', 'Sorting, binary search & two pointers', 'Core patterns', 120, ['sortings', 'binary search', 'two pointers'], 'Identify sorted monotonic predicates and implement pointer sweeps.', [cp], [cf(706, 'B', 'Interesting drink')]),
    step('construct', 'Greedy & constructive reasoning', 'Core patterns', 120, ['greedy', 'constructive algorithms'], 'Write an invariant or proof before coding a constructive solution.', [cp], [cf(160, 'A', 'Twins')]),
    step('prefix', 'Prefix sums & frequency', 'Core patterns', 120, ['data structures', 'prefix sum'], 'Solve range queries with precomputed sums and maps.', [cp], [cf(313, 'B', 'Ilya and Queries')]),
    step('dp', 'Dynamic programming', 'Advanced patterns', 180, ['dp', 'dynamic programming'], 'Build state transitions, trace iterative and memoized solutions.', [cp], [cf(189, 'A', 'Cut Ribbon')]),
    step('graphs', 'Graphs & shortest paths', 'Advanced patterns', 150, ['graphs', 'dfs and similar', 'shortest paths'], 'Implement BFS, DFS, Dijkstra and test unreachable vertices.', [cp], [cf(20, 'C', 'Dijkstra?')]),
    step('ds', 'DSU & range queries', 'Advanced patterns', 180, ['dsu', 'data structures', 'trees'], 'Implement union-find and Fenwick tree; compare range structures.', [cp], [], 1),
    step('contest', 'Virtual contest & upsolving', 'Mastery', 180, ['implementation', 'greedy', 'dp'], 'Finish a virtual contest, upsolve two missed problems and write a postmortem.', [doc('Codeforces contests', 'https://codeforces.com/contests')], [])
];
const web = [
    step('web', 'Web & HTTP fundamentals', 'Foundations', 90, ['web', 'http'], 'Trace a request from browser to server and explain status codes.', [doc('HTTP overview', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview')]),
    step('html', 'Semantic HTML & accessibility', 'Foundations', 120, ['html', 'accessibility'], 'Build an accessible form with semantic headings, labels and keyboard navigation.', [mdn]),
    step('css', 'Responsive CSS & layouts', 'Foundations', 150, ['css', 'responsive design'], 'Build a responsive grid, mobile layout and accessible theme using CSS.', [mdn]),
    step('js', 'JavaScript fundamentals', 'Core skills', 180, ['javascript'], 'Implement async data fetching, array methods and error handling.', [doc('JavaScript guide', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide')]),
    step('git', 'Git & collaboration', 'Core skills', 90, ['git'], 'Create a branch, commit, resolve a conflict and explain a pull request.', [doc('Pro Git book', 'https://git-scm.com/book/en/v2')]),
    step('react', 'React components & state', 'Build', 180, ['react'], 'Build a controlled form and a data-driven list with reusable components.', [doc('React Learn', 'https://react.dev/learn')]),
    step('frontend', 'Frontend project & testing', 'Build', 180, ['react', 'testing'], 'Ship a responsive app with loading, empty, error and success states.', [doc('React Learn', 'https://react.dev/learn')]),
];
const back = [
    step('node', 'Node.js & server fundamentals', 'Backend', 120, ['nodejs', 'javascript'], 'Create a small HTTP server, explain async I/O and handle errors.', [doc('Node.js learn', 'https://nodejs.org/en/learn')]),
    step('api', 'Express & REST APIs', 'Backend', 150, ['express', 'api'], 'Implement validated CRUD endpoints with consistent response status codes.', [doc('Express guide', 'https://expressjs.com/en/guide/routing.html')]),
    step('sql', 'SQL & data modeling', 'Backend', 180, ['sql', 'database'], 'Design relational tables, foreign keys and indexes; practice joins.', [doc('PostgreSQL tutorial', 'https://www.postgresql.org/docs/current/tutorial.html')]),
    step('auth', 'Authentication & authorization', 'Backend', 180, ['security', 'authentication'], 'Use verified authentication and enforce resource ownership server-side.', [doc('OWASP authorization guidance', 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html')]),
    step('test', 'Backend tests & reliability', 'Delivery', 150, ['testing', 'api'], 'Add API integration tests, pagination, rate limits and error handling.', [doc('Node.js testing', 'https://nodejs.org/en/learn/test-runner/introduction')]),
    step('deployment', 'Deployment & observability', 'Delivery', 120, ['deployment'], 'Deploy a test environment, configure secrets server-side and add a health check.', [doc('Vercel documentation', 'https://vercel.com/docs'), doc('Render documentation', 'https://render.com/docs')]),
    step('project', 'Capstone project', 'Delivery', 240, ['project'], 'Build and document a real app with authenticated CRUD, tests and deployment.', [doc('GitHub Docs', 'https://docs.github.com/')])
];
const tracks = {
    dsa: { title: 'Data Structures & Algorithms', description: 'Interview-ready problem solving', steps: dsaSteps },
    cp: { title: 'Competitive Programming', description: 'Contest patterns and upsolving', steps: cpSteps },
    frontend: { title: 'Frontend Development', description: 'Accessible, responsive web apps', steps: web },
    backend: { title: 'Backend Development', description: 'APIs, SQL, security and deployment', steps: [web[0], web[3], web[4], ...back] },
    fullstack: { title: 'Full Stack Development', description: 'From browser to production', steps: [...web, ...back] }
};
const levels = ['beginner', 'intermediate', 'advanced'];
function generate(track, level) {
    const src = tracks[track]; if (!src || !levels.includes(level)) return null;
    const list = src.steps.filter(s => s.level === 0 || level !== 'beginner');
    // Self-selected level adjusts effort, not completion or verified platform skill.
    return list.map(({ level: _, ...s }) => ({ ...s, minutes: Math.round(Number(s.minutes) * (level === 'advanced' ? 0.75 : level === 'intermediate' ? 0.9 : 1) / 5) * 5, status: 'todo' }));
}
module.exports = { tracks, levels, generate };

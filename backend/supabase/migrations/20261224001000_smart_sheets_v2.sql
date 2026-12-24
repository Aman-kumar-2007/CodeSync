-- Smart Sheets V2.0: additive, owner-bound progress and paginated browsing.
begin;
alter table cs_sheets.bank add column if not exists learning_stage smallint check(learning_stage between 1 and 3);
alter table cs_sheets.progress add column if not exists practice_status text not null default 'pending' check(practice_status in ('pending','attempted','solved','review'));
alter table cs_sheets.progress add column if not exists review_due date;
alter table cs_sheets.progress add column if not exists review_step smallint not null default 0 check(review_step between 0 and 4);
alter table cs_sheets.progress add column if not exists last_practiced date;
create table if not exists cs_sheets.preferences(uid uuid primary key references public.users(id) on delete cascade,daily_target int not null default 5 check(daily_target between 1 and 30));
create table if not exists cs_sheets.practice_days(uid uuid not null references public.users(id) on delete cascade,problem_id text not null references cs_sheets.bank(id),day date not null,primary key(uid,day,problem_id));
alter table cs_sheets.preferences enable row level security;
alter table cs_sheets.practice_days enable row level security;
revoke all on cs_sheets.preferences,cs_sheets.practice_days from public,anon,authenticated,service_role;
create index if not exists cs_sheets_bank_topic on cs_sheets.bank(topic,difficulty,title,id);
create index if not exists cs_sheets_progress_due on cs_sheets.progress(uid,review_due) where review_due is not null;
create index if not exists cs_sheets_members_problem on cs_sheets.members(problem_id,sheet_id);
-- Seed only new public problem links. Existing entries and sheet memberships stay intact.
insert into cs_sheets.bank(id,platform,external_key,title,url,topic,difficulty,learning_stage) values
('lc:merge-sorted-array','LeetCode','merge-sorted-array','Merge Sorted Array','https://leetcode.com/problems/merge-sorted-array/','Arrays & Hashing','Easy',1),
('lc:majority-element','LeetCode','majority-element','Majority Element','https://leetcode.com/problems/majority-element/','Arrays & Hashing','Easy',1),
('lc:best-time-to-buy-and-sell-stock','LeetCode','best-time-to-buy-and-sell-stock','Best Time to Buy and Sell Stock','https://leetcode.com/problems/best-time-to-buy-and-sell-stock/','Arrays & Hashing','Easy',1),
('lc:product-of-array-except-self','LeetCode','product-of-array-except-self','Product of Array Except Self','https://leetcode.com/problems/product-of-array-except-self/','Arrays & Hashing','Medium',2),
('lc:roman-to-integer','LeetCode','roman-to-integer','Roman to Integer','https://leetcode.com/problems/roman-to-integer/','Strings','Easy',1),
('lc:longest-common-prefix','LeetCode','longest-common-prefix','Longest Common Prefix','https://leetcode.com/problems/longest-common-prefix/','Strings','Easy',1),
('lc:valid-palindrome','LeetCode','valid-palindrome','Valid Palindrome','https://leetcode.com/problems/valid-palindrome/','Two Pointers','Easy',1),
('lc:is-subsequence','LeetCode','is-subsequence','Is Subsequence','https://leetcode.com/problems/is-subsequence/','Two Pointers','Easy',1),
('lc:container-with-most-water','LeetCode','container-with-most-water','Container With Most Water','https://leetcode.com/problems/container-with-most-water/','Two Pointers','Medium',2),
('lc:3sum','LeetCode','3sum','3Sum','https://leetcode.com/problems/3sum/','Two Pointers','Medium',2),
('lc:minimum-size-subarray-sum','LeetCode','minimum-size-subarray-sum','Minimum Size Subarray Sum','https://leetcode.com/problems/minimum-size-subarray-sum/','Sliding Window','Medium',2),
('lc:minimum-window-substring','LeetCode','minimum-window-substring','Minimum Window Substring','https://leetcode.com/problems/minimum-window-substring/','Sliding Window','Hard',3),
('lc:valid-sudoku','LeetCode','valid-sudoku','Valid Sudoku','https://leetcode.com/problems/valid-sudoku/','Matrix','Medium',2),
('lc:spiral-matrix','LeetCode','spiral-matrix','Spiral Matrix','https://leetcode.com/problems/spiral-matrix/','Matrix','Medium',2),
('lc:rotate-image','LeetCode','rotate-image','Rotate Image','https://leetcode.com/problems/rotate-image/','Matrix','Medium',2),
('lc:set-matrix-zeroes','LeetCode','set-matrix-zeroes','Set Matrix Zeroes','https://leetcode.com/problems/set-matrix-zeroes/','Matrix','Medium',2),
('lc:ransom-note','LeetCode','ransom-note','Ransom Note','https://leetcode.com/problems/ransom-note/','Arrays & Hashing','Easy',1),
('lc:isomorphic-strings','LeetCode','isomorphic-strings','Isomorphic Strings','https://leetcode.com/problems/isomorphic-strings/','Arrays & Hashing','Easy',1),
('lc:group-anagrams','LeetCode','group-anagrams','Group Anagrams','https://leetcode.com/problems/group-anagrams/','Arrays & Hashing','Medium',2),
('lc:happy-number','LeetCode','happy-number','Happy Number','https://leetcode.com/problems/happy-number/','Arrays & Hashing','Easy',1),
('lc:longest-consecutive-sequence','LeetCode','longest-consecutive-sequence','Longest Consecutive Sequence','https://leetcode.com/problems/longest-consecutive-sequence/','Arrays & Hashing','Medium',2),
('lc:summary-ranges','LeetCode','summary-ranges','Summary Ranges','https://leetcode.com/problems/summary-ranges/','Sorting & Intervals','Easy',1),
('lc:insert-interval','LeetCode','insert-interval','Insert Interval','https://leetcode.com/problems/insert-interval/','Sorting & Intervals','Medium',2),
('lc:minimum-number-of-arrows-to-burst-balloons','LeetCode','minimum-number-of-arrows-to-burst-balloons','Minimum Number of Arrows to Burst Balloons','https://leetcode.com/problems/minimum-number-of-arrows-to-burst-balloons/','Sorting & Intervals','Medium',2),
('lc:simplify-path','LeetCode','simplify-path','Simplify Path','https://leetcode.com/problems/simplify-path/','Stacks','Medium',2),
('lc:min-stack','LeetCode','min-stack','Min Stack','https://leetcode.com/problems/min-stack/','Stacks','Medium',2),
('lc:evaluate-reverse-polish-notation','LeetCode','evaluate-reverse-polish-notation','Evaluate Reverse Polish Notation','https://leetcode.com/problems/evaluate-reverse-polish-notation/','Stacks','Medium',2),
('lc:add-two-numbers','LeetCode','add-two-numbers','Add Two Numbers','https://leetcode.com/problems/add-two-numbers/','Linked Lists','Medium',2),
('lc:merge-two-sorted-lists','LeetCode','merge-two-sorted-lists','Merge Two Sorted Lists','https://leetcode.com/problems/merge-two-sorted-lists/','Linked Lists','Easy',1),
('lc:copy-list-with-random-pointer','LeetCode','copy-list-with-random-pointer','Copy List with Random Pointer','https://leetcode.com/problems/copy-list-with-random-pointer/','Linked Lists','Medium',2),
('lc:reverse-linked-list-ii','LeetCode','reverse-linked-list-ii','Reverse Linked List II','https://leetcode.com/problems/reverse-linked-list-ii/','Linked Lists','Medium',2),
('lc:remove-nth-node-from-end-of-list','LeetCode','remove-nth-node-from-end-of-list','Remove Nth Node From End of List','https://leetcode.com/problems/remove-nth-node-from-end-of-list/','Linked Lists','Medium',2),
('lc:lru-cache','LeetCode','lru-cache','LRU Cache','https://leetcode.com/problems/lru-cache/','Linked Lists','Medium',2),
('lc:same-tree','LeetCode','same-tree','Same Tree','https://leetcode.com/problems/same-tree/','Trees','Easy',1),
('lc:invert-binary-tree','LeetCode','invert-binary-tree','Invert Binary Tree','https://leetcode.com/problems/invert-binary-tree/','Trees','Easy',1),
('lc:symmetric-tree','LeetCode','symmetric-tree','Symmetric Tree','https://leetcode.com/problems/symmetric-tree/','Trees','Easy',1),
('lc:path-sum','LeetCode','path-sum','Path Sum','https://leetcode.com/problems/path-sum/','Trees','Easy',1),
('lc:binary-tree-maximum-path-sum','LeetCode','binary-tree-maximum-path-sum','Binary Tree Maximum Path Sum','https://leetcode.com/problems/binary-tree-maximum-path-sum/','Trees','Hard',3),
('lc:lowest-common-ancestor-of-a-binary-tree','LeetCode','lowest-common-ancestor-of-a-binary-tree','Lowest Common Ancestor of a Binary Tree','https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/','Trees','Medium',2),
('lc:binary-tree-right-side-view','LeetCode','binary-tree-right-side-view','Binary Tree Right Side View','https://leetcode.com/problems/binary-tree-right-side-view/','Trees','Medium',2),
('lc:binary-tree-level-order-traversal','LeetCode','binary-tree-level-order-traversal','Binary Tree Level Order Traversal','https://leetcode.com/problems/binary-tree-level-order-traversal/','Trees','Medium',2),
('lc:kth-smallest-element-in-a-bst','LeetCode','kth-smallest-element-in-a-bst','Kth Smallest Element in a BST','https://leetcode.com/problems/kth-smallest-element-in-a-bst/','Trees','Medium',2),
('lc:validate-binary-search-tree','LeetCode','validate-binary-search-tree','Validate Binary Search Tree','https://leetcode.com/problems/validate-binary-search-tree/','Trees','Medium',2),
('lc:surrounded-regions','LeetCode','surrounded-regions','Surrounded Regions','https://leetcode.com/problems/surrounded-regions/','Graphs','Medium',2),
('lc:clone-graph','LeetCode','clone-graph','Clone Graph','https://leetcode.com/problems/clone-graph/','Graphs','Medium',2),
('lc:course-schedule','LeetCode','course-schedule','Course Schedule','https://leetcode.com/problems/course-schedule/','Graphs','Medium',2),
('lc:course-schedule-ii','LeetCode','course-schedule-ii','Course Schedule II','https://leetcode.com/problems/course-schedule-ii/','Graphs','Medium',2),
('lc:word-ladder','LeetCode','word-ladder','Word Ladder','https://leetcode.com/problems/word-ladder/','Graphs','Hard',3),
('lc:implement-trie-prefix-tree','LeetCode','implement-trie-prefix-tree','Implement Trie (Prefix Tree)','https://leetcode.com/problems/implement-trie-prefix-tree/','Tries','Medium',2),
('lc:design-add-and-search-words-data-structure','LeetCode','design-add-and-search-words-data-structure','Design Add and Search Words Data Structure','https://leetcode.com/problems/design-add-and-search-words-data-structure/','Tries','Medium',2),
('lc:letter-combinations-of-a-phone-number','LeetCode','letter-combinations-of-a-phone-number','Letter Combinations of a Phone Number','https://leetcode.com/problems/letter-combinations-of-a-phone-number/','Backtracking','Medium',2),
('lc:permutations','LeetCode','permutations','Permutations','https://leetcode.com/problems/permutations/','Backtracking','Medium',2),
('lc:combination-sum','LeetCode','combination-sum','Combination Sum','https://leetcode.com/problems/combination-sum/','Backtracking','Medium',2),
('lc:generate-parentheses','LeetCode','generate-parentheses','Generate Parentheses','https://leetcode.com/problems/generate-parentheses/','Backtracking','Medium',2),
('lc:word-search','LeetCode','word-search','Word Search','https://leetcode.com/problems/word-search/','Backtracking','Medium',2),
('lc:convert-sorted-array-to-binary-search-tree','LeetCode','convert-sorted-array-to-binary-search-tree','Convert Sorted Array to Binary Search Tree','https://leetcode.com/problems/convert-sorted-array-to-binary-search-tree/','Trees','Easy',1),
('lc:sort-list','LeetCode','sort-list','Sort List','https://leetcode.com/problems/sort-list/','Linked Lists','Medium',2),
('lc:maximum-subarray','LeetCode','maximum-subarray','Maximum Subarray','https://leetcode.com/problems/maximum-subarray/','Arrays & Hashing','Medium',2),
('lc:search-insert-position','LeetCode','search-insert-position','Search Insert Position','https://leetcode.com/problems/search-insert-position/','Binary Search','Easy',1),
('lc:search-a-2d-matrix','LeetCode','search-a-2d-matrix','Search a 2D Matrix','https://leetcode.com/problems/search-a-2d-matrix/','Binary Search','Medium',2),
('lc:find-peak-element','LeetCode','find-peak-element','Find Peak Element','https://leetcode.com/problems/find-peak-element/','Binary Search','Medium',2),
('lc:search-in-rotated-sorted-array','LeetCode','search-in-rotated-sorted-array','Search in Rotated Sorted Array','https://leetcode.com/problems/search-in-rotated-sorted-array/','Binary Search','Medium',2),
('lc:find-minimum-in-rotated-sorted-array','LeetCode','find-minimum-in-rotated-sorted-array','Find Minimum in Rotated Sorted Array','https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/','Binary Search','Medium',2),
('lc:median-of-two-sorted-arrays','LeetCode','median-of-two-sorted-arrays','Median of Two Sorted Arrays','https://leetcode.com/problems/median-of-two-sorted-arrays/','Binary Search','Hard',3),
('lc:kth-largest-element-in-an-array','LeetCode','kth-largest-element-in-an-array','Kth Largest Element in an Array','https://leetcode.com/problems/kth-largest-element-in-an-array/','Heaps','Medium',2),
('lc:find-median-from-data-stream','LeetCode','find-median-from-data-stream','Find Median from Data Stream','https://leetcode.com/problems/find-median-from-data-stream/','Heaps','Hard',3),
('lc:reverse-bits','LeetCode','reverse-bits','Reverse Bits','https://leetcode.com/problems/reverse-bits/','Bit Manipulation','Easy',1),
('lc:number-of-1-bits','LeetCode','number-of-1-bits','Number of 1 Bits','https://leetcode.com/problems/number-of-1-bits/','Bit Manipulation','Easy',1),
('lc:single-number','LeetCode','single-number','Single Number','https://leetcode.com/problems/single-number/','Bit Manipulation','Easy',1),
('lc:palindrome-number','LeetCode','palindrome-number','Palindrome Number','https://leetcode.com/problems/palindrome-number/','Math','Easy',1),
('lc:plus-one','LeetCode','plus-one','Plus One','https://leetcode.com/problems/plus-one/','Math','Easy',1),
('lc:sqrtx','LeetCode','sqrtx','Sqrt(x)','https://leetcode.com/problems/sqrtx/','Math','Easy',1),
('lc:house-robber','LeetCode','house-robber','House Robber','https://leetcode.com/problems/house-robber/','Dynamic Programming','Medium',2),
('lc:word-break','LeetCode','word-break','Word Break','https://leetcode.com/problems/word-break/','Dynamic Programming','Medium',2),
('lc:longest-increasing-subsequence','LeetCode','longest-increasing-subsequence','Longest Increasing Subsequence','https://leetcode.com/problems/longest-increasing-subsequence/','Dynamic Programming','Medium',2),
('lc:triangle','LeetCode','triangle','Triangle','https://leetcode.com/problems/triangle/','Dynamic Programming','Medium',2),
('lc:minimum-path-sum','LeetCode','minimum-path-sum','Minimum Path Sum','https://leetcode.com/problems/minimum-path-sum/','Dynamic Programming','Medium',2),
('lc:unique-paths-ii','LeetCode','unique-paths-ii','Unique Paths II','https://leetcode.com/problems/unique-paths-ii/','Dynamic Programming','Medium',2),
('lc:longest-palindromic-substring','LeetCode','longest-palindromic-substring','Longest Palindromic Substring','https://leetcode.com/problems/longest-palindromic-substring/','Dynamic Programming','Medium',2),
('lc:edit-distance','LeetCode','edit-distance','Edit Distance','https://leetcode.com/problems/edit-distance/','Dynamic Programming','Medium',2),
('lc:maximal-square','LeetCode','maximal-square','Maximal Square','https://leetcode.com/problems/maximal-square/','Dynamic Programming','Medium',2),
('cses:1071','CSES','1071','Number Spiral','https://cses.fi/problemset/task/1071/','Math','Unrated',1),
('cses:1072','CSES','1072','Two Knights','https://cses.fi/problemset/task/1072/','Math','Unrated',1),
('cses:1092','CSES','1092','Two Sets','https://cses.fi/problemset/task/1092/','Math','Unrated',1),
('cses:1618','CSES','1618','Trailing Zeros','https://cses.fi/problemset/task/1618/','Math','Unrated',1),
('cses:1754','CSES','1754','Coin Piles','https://cses.fi/problemset/task/1754/','Math','Unrated',1),
('cses:1755','CSES','1755','Palindrome Reorder','https://cses.fi/problemset/task/1755/','Backtracking','Unrated',1),
('cses:2165','CSES','2165','Tower of Hanoi','https://cses.fi/problemset/task/2165/','Backtracking','Unrated',2),
('cses:1622','CSES','1622','Creating Strings','https://cses.fi/problemset/task/1622/','Backtracking','Unrated',2),
('cses:1623','CSES','1623','Apple Division','https://cses.fi/problemset/task/1623/','Backtracking','Unrated',2),
('cses:1091','CSES','1091','Concert Tickets','https://cses.fi/problemset/task/1091/','Sorting & Intervals','Unrated',2),
('cses:1619','CSES','1619','Restaurant Customers','https://cses.fi/problemset/task/1619/','Sorting & Intervals','Unrated',2),
('cses:1074','CSES','1074','Stick Lengths','https://cses.fi/problemset/task/1074/','Sorting & Intervals','Unrated',2),
('cses:2183','CSES','2183','Missing Coin Sum','https://cses.fi/problemset/task/2183/','Sorting & Intervals','Unrated',2),
('cses:2216','CSES','2216','Collecting Numbers','https://cses.fi/problemset/task/2216/','Sorting & Intervals','Unrated',2),
('cses:1141','CSES','1141','Playlist','https://cses.fi/problemset/task/1141/','Sliding Window','Unrated',2),
('cses:1073','CSES','1073','Towers','https://cses.fi/problemset/task/1073/','Sliding Window','Unrated',2),
('cses:1163','CSES','1163','Traffic Lights','https://cses.fi/problemset/task/1163/','Sliding Window','Unrated',2),
('cses:1164','CSES','1164','Room Allocation','https://cses.fi/problemset/task/1164/','Binary Search','Unrated',2),
('cses:1620','CSES','1620','Factory Machines','https://cses.fi/problemset/task/1620/','Binary Search','Unrated',2),
('cses:1641','CSES','1641','Sum of Three Values','https://cses.fi/problemset/task/1641/','Arrays & Hashing','Unrated',2),
('cses:1645','CSES','1645','Nearest Smaller Values','https://cses.fi/problemset/task/1645/','Stacks','Unrated',2),
('cses:1660','CSES','1660','Subarray Sums I','https://cses.fi/problemset/task/1660/','Arrays & Hashing','Unrated',2),
('cses:1661','CSES','1661','Subarray Sums II','https://cses.fi/problemset/task/1661/','Arrays & Hashing','Unrated',2),
('cses:1085','CSES','1085','Array Division','https://cses.fi/problemset/task/1085/','Binary Search','Unrated',2),
('cses:1635','CSES','1635','Coin Combinations I','https://cses.fi/problemset/task/1635/','Dynamic Programming','Unrated',2),
('cses:1636','CSES','1636','Coin Combinations II','https://cses.fi/problemset/task/1636/','Dynamic Programming','Unrated',2),
('cses:1638','CSES','1638','Grid Paths I','https://cses.fi/problemset/task/1638/','Dynamic Programming','Unrated',2),
('cses:1746','CSES','1746','Array Description','https://cses.fi/problemset/task/1746/','Dynamic Programming','Unrated',2),
('cses:2413','CSES','2413','Counting Towers','https://cses.fi/problemset/task/2413/','Dynamic Programming','Unrated',2),
('cses:1639','CSES','1639','Edit Distance','https://cses.fi/problemset/task/1639/','Dynamic Programming','Unrated',2),
('cses:3403','CSES','3403','Longest Common Subsequence','https://cses.fi/problemset/task/3403/','Dynamic Programming','Unrated',2),
('cses:1744','CSES','1744','Rectangle Cutting','https://cses.fi/problemset/task/1744/','Dynamic Programming','Unrated',2),
('cses:1745','CSES','1745','Money Sums','https://cses.fi/problemset/task/1745/','Dynamic Programming','Unrated',2),
('cses:1097','CSES','1097','Removal Game','https://cses.fi/problemset/task/1097/','Dynamic Programming','Unrated',2),
('cses:1093','CSES','1093','Two Sets II','https://cses.fi/problemset/task/1093/','Dynamic Programming','Unrated',2),
('cses:1145','CSES','1145','Increasing Subsequence','https://cses.fi/problemset/task/1145/','Dynamic Programming','Unrated',2),
('cses:1140','CSES','1140','Projects','https://cses.fi/problemset/task/1140/','Dynamic Programming','Unrated',2),
('cses:1192','CSES','1192','Counting Rooms','https://cses.fi/problemset/task/1192/','Graphs','Unrated',2),
('cses:1193','CSES','1193','Labyrinth','https://cses.fi/problemset/task/1193/','Graphs','Unrated',2),
('cses:1666','CSES','1666','Building Roads','https://cses.fi/problemset/task/1666/','Graphs','Unrated',2),
('cses:1667','CSES','1667','Message Route','https://cses.fi/problemset/task/1667/','Graphs','Unrated',2),
('cses:1668','CSES','1668','Building Teams','https://cses.fi/problemset/task/1668/','Graphs','Unrated',2),
('cses:1669','CSES','1669','Round Trip','https://cses.fi/problemset/task/1669/','Graphs','Unrated',2),
('cses:1671','CSES','1671','Shortest Routes I','https://cses.fi/problemset/task/1671/','Graphs','Unrated',3),
('cses:1672','CSES','1672','Shortest Routes II','https://cses.fi/problemset/task/1672/','Graphs','Unrated',3),
('cses:1678','CSES','1678','Round Trip II','https://cses.fi/problemset/task/1678/','Graphs','Unrated',3),
('cses:1679','CSES','1679','Course Schedule','https://cses.fi/problemset/task/1679/','Graphs','Unrated',3),
('cses:1680','CSES','1680','Longest Flight Route','https://cses.fi/problemset/task/1680/','Graphs','Unrated',3),
('cses:1675','CSES','1675','Road Reparation','https://cses.fi/problemset/task/1675/','Graphs','Unrated',3),
('cses:1676','CSES','1676','Road Construction','https://cses.fi/problemset/task/1676/','Graphs','Unrated',3),
('cses:1646','CSES','1646','Static Range Sum Queries','https://cses.fi/problemset/task/1646/','Range Queries','Unrated',3),
('cses:1647','CSES','1647','Static Range Minimum Queries','https://cses.fi/problemset/task/1647/','Range Queries','Unrated',3),
('cses:1648','CSES','1648','Dynamic Range Sum Queries','https://cses.fi/problemset/task/1648/','Range Queries','Unrated',3),
('cses:1650','CSES','1650','Range Xor Queries','https://cses.fi/problemset/task/1650/','Range Queries','Unrated',3),
('cses:1674','CSES','1674','Subordinates','https://cses.fi/problemset/task/1674/','Trees','Unrated',3),
('cses:1130','CSES','1130','Tree Matching','https://cses.fi/problemset/task/1130/','Trees','Unrated',3),
('cses:1131','CSES','1131','Tree Diameter','https://cses.fi/problemset/task/1131/','Trees','Unrated',3),
('cses:1132','CSES','1132','Tree Distances I','https://cses.fi/problemset/task/1132/','Trees','Unrated',3),
('cses:1133','CSES','1133','Tree Distances II','https://cses.fi/problemset/task/1133/','Trees','Unrated',3),
('cses:1687','CSES','1687','Company Queries I','https://cses.fi/problemset/task/1687/','Trees','Unrated',3),
('cses:1688','CSES','1688','Company Queries II','https://cses.fi/problemset/task/1688/','Trees','Unrated',3),
('cses:1135','CSES','1135','Distance Queries','https://cses.fi/problemset/task/1135/','Trees','Unrated',3),
('cses:1137','CSES','1137','Subtree Queries','https://cses.fi/problemset/task/1137/','Trees','Unrated',3),
('cses:1095','CSES','1095','Exponentiation','https://cses.fi/problemset/task/1095/','Math','Unrated',3),
('cses:1713','CSES','1713','Counting Divisors','https://cses.fi/problemset/task/1713/','Math','Unrated',3),
('cses:1753','CSES','1753','String Matching','https://cses.fi/problemset/task/1753/','Strings','Unrated',3),
('cses:1732','CSES','1732','Finding Borders','https://cses.fi/problemset/task/1732/','Strings','Unrated',3),
('lc:combine-two-tables','LeetCode','combine-two-tables','Combine Two Tables','https://leetcode.com/problems/combine-two-tables/','SQL Joins','Easy',1),
('lc:second-highest-salary','LeetCode','second-highest-salary','Second Highest Salary','https://leetcode.com/problems/second-highest-salary/','SQL Subqueries','Medium',2),
('lc:employees-earning-more-than-their-managers','LeetCode','employees-earning-more-than-their-managers','Employees Earning More Than Their Managers','https://leetcode.com/problems/employees-earning-more-than-their-managers/','SQL Joins','Easy',1),
('lc:duplicate-emails','LeetCode','duplicate-emails','Duplicate Emails','https://leetcode.com/problems/duplicate-emails/','SQL Aggregation','Easy',1),
('lc:customers-who-never-order','LeetCode','customers-who-never-order','Customers Who Never Order','https://leetcode.com/problems/customers-who-never-order/','SQL Joins','Easy',1),
('lc:rising-temperature','LeetCode','rising-temperature','Rising Temperature','https://leetcode.com/problems/rising-temperature/','SQL Joins','Easy',1),
('lc:big-countries','LeetCode','big-countries','Big Countries','https://leetcode.com/problems/big-countries/','SQL Basics','Easy',1),
('lc:recyclable-and-low-fat-products','LeetCode','recyclable-and-low-fat-products','Recyclable and Low Fat Products','https://leetcode.com/problems/recyclable-and-low-fat-products/','SQL Basics','Easy',1),
('lc:find-customer-referee','LeetCode','find-customer-referee','Find Customer Referee','https://leetcode.com/problems/find-customer-referee/','SQL Basics','Easy',1),
('lc:article-views-i','LeetCode','article-views-i','Article Views I','https://leetcode.com/problems/article-views-i/','SQL Basics','Easy',1),
('lc:invalid-tweets','LeetCode','invalid-tweets','Invalid Tweets','https://leetcode.com/problems/invalid-tweets/','SQL Basics','Easy',1),
('lc:replace-employee-id-with-the-unique-identifier','LeetCode','replace-employee-id-with-the-unique-identifier','Replace Employee ID With The Unique Identifier','https://leetcode.com/problems/replace-employee-id-with-the-unique-identifier/','SQL Joins','Easy',1),
('lc:product-sales-analysis-i','LeetCode','product-sales-analysis-i','Product Sales Analysis I','https://leetcode.com/problems/product-sales-analysis-i/','SQL Joins','Easy',1),
('lc:customer-who-visited-but-did-not-make-any-transactions','LeetCode','customer-who-visited-but-did-not-make-any-transactions','Customer Who Visited but Did Not Make Any Transactions','https://leetcode.com/problems/customer-who-visited-but-did-not-make-any-transactions/','SQL Joins','Easy',1),
('lc:average-time-of-process-per-machine','LeetCode','average-time-of-process-per-machine','Average Time of Process per Machine','https://leetcode.com/problems/average-time-of-process-per-machine/','SQL Aggregation','Easy',1),
('lc:employee-bonus','LeetCode','employee-bonus','Employee Bonus','https://leetcode.com/problems/employee-bonus/','SQL Joins','Easy',1),
('lc:students-and-examinations','LeetCode','students-and-examinations','Students and Examinations','https://leetcode.com/problems/students-and-examinations/','SQL Joins','Easy',1),
('lc:managers-with-at-least-5-direct-reports','LeetCode','managers-with-at-least-5-direct-reports','Managers with at Least 5 Direct Reports','https://leetcode.com/problems/managers-with-at-least-5-direct-reports/','SQL Aggregation','Medium',2),
('lc:confirmation-rate','LeetCode','confirmation-rate','Confirmation Rate','https://leetcode.com/problems/confirmation-rate/','SQL Aggregation','Medium',2),
('lc:not-boring-movies','LeetCode','not-boring-movies','Not Boring Movies','https://leetcode.com/problems/not-boring-movies/','SQL Basics','Easy',1),
('lc:average-selling-price','LeetCode','average-selling-price','Average Selling Price','https://leetcode.com/problems/average-selling-price/','SQL Aggregation','Easy',1),
('lc:project-employees-i','LeetCode','project-employees-i','Project Employees I','https://leetcode.com/problems/project-employees-i/','SQL Joins','Easy',1),
('lc:percentage-of-users-attended-a-contest','LeetCode','percentage-of-users-attended-a-contest','Percentage of Users Attended a Contest','https://leetcode.com/problems/percentage-of-users-attended-a-contest/','SQL Aggregation','Easy',1),
('lc:queries-quality-and-percentage','LeetCode','queries-quality-and-percentage','Queries Quality and Percentage','https://leetcode.com/problems/queries-quality-and-percentage/','SQL Aggregation','Easy',1),
('lc:monthly-transactions-i','LeetCode','monthly-transactions-i','Monthly Transactions I','https://leetcode.com/problems/monthly-transactions-i/','SQL Aggregation','Medium',2),
('lc:immediate-food-delivery-ii','LeetCode','immediate-food-delivery-ii','Immediate Food Delivery II','https://leetcode.com/problems/immediate-food-delivery-ii/','SQL Subqueries','Medium',2),
('lc:game-play-analysis-iv','LeetCode','game-play-analysis-iv','Game Play Analysis IV','https://leetcode.com/problems/game-play-analysis-iv/','SQL Subqueries','Medium',2),
('lc:number-of-unique-subjects-taught-by-each-teacher','LeetCode','number-of-unique-subjects-taught-by-each-teacher','Number of Unique Subjects Taught by Each Teacher','https://leetcode.com/problems/number-of-unique-subjects-taught-by-each-teacher/','SQL Aggregation','Easy',1),
('lc:user-activity-for-the-past-30-days-i','LeetCode','user-activity-for-the-past-30-days-i','User Activity for the Past 30 Days I','https://leetcode.com/problems/user-activity-for-the-past-30-days-i/','SQL Aggregation','Easy',1)
on conflict do nothing;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000005','DSA Mastery','A structured progression through essential data structures and algorithms.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where platform='LeetCode' and topic not like 'SQL %' order by pos limit 500)x;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000006','Interview Patterns Plus','Practice the common interview patterns from foundations to advanced questions.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where platform='LeetCode' and topic in ('Arrays & Hashing','Two Pointers','Sliding Window','Binary Search','Sorting & Intervals','Stacks','Linked Lists','Trees','Graphs','Heaps','Backtracking','Dynamic Programming','Tries') order by pos limit 500)x;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000007','Competitive Programming Path','Build contest fundamentals, then move into graph, range and tree algorithms.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where platform in ('Codeforces','CSES') order by pos limit 500)x;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000008','Dynamic Programming Lab','Progress from recurrence basics to multiple-state and sequence DP.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where topic='Dynamic Programming' order by pos limit 500)x;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000009','Graphs and Trees','Traverse, model connectivity, shortest paths and tree structures.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where topic in ('Graphs','Trees') order by pos limit 500)x;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000010','SQL Interview Practice','Learn SELECT queries, joins and aggregation using public SQL exercises.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where topic like 'SQL %' order by pos limit 500)x;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000011','Beginner Essentials','Easy and introductory problems for getting started.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,x.id,x.pos from inserted cross join (select id,row_number() over(order by coalesce(learning_stage,case difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end),topic,title,id)::int pos from cs_sheets.bank where topic not like 'SQL %' and (difficulty='Easy' or learning_stage=1) order by pos limit 500)x;
-- V1 RPC is retained for older clients and custom/admin sheet writes.
create or replace function public.cs_sheets_v2(p_uid uuid,p_op text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare today date:=(now() at time zone 'Asia/Kolkata')::date; pid text; desired text; old cs_sheets.progress%rowtype; 
 target int; scope text; v_sheet_id uuid; page_no int; page_size int:=24; search_text text; topic_filter text; difficulty_filter text; platform_filter text; state_filter text; roadmap_text text; imports text[]:=array[]::text[]; verified_ids text[]:=array[]::text[]; result jsonb;
begin
 if not public.cs_student_allowed(p_uid) or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and not maintenance and smart_revision) then raise insufficient_privilege;end if;
 if p_op is null or p_op not in ('browse','update','goal','reviewed') or jsonb_typeof(p_args) is distinct from 'object' then raise invalid_parameter_value;end if;
 if p_op<>'browse' then
  perform pg_advisory_xact_lock(hashtextextended('sheets:'||p_uid::text,0));
  if p_op='goal' then
   if jsonb_typeof(p_args->'target') is distinct from 'number' or (p_args->>'target')::int not between 1 and 30 then raise invalid_parameter_value;end if;
   insert into cs_sheets.preferences(uid,daily_target) values(p_uid,(p_args->>'target')::int) on conflict(uid) do update set daily_target=excluded.daily_target;
  else
   pid:=p_args->>'id';
   if not exists(select from cs_sheets.bank where id=pid) then raise invalid_parameter_value;end if;
   insert into cs_sheets.progress(uid,problem_id) values(p_uid,pid) on conflict do nothing;
   select * into old from cs_sheets.progress where uid=p_uid and problem_id=pid for update;
   if p_op='reviewed' then
    -- Repeated same-day reviews never accelerate the interval or inflate daily completion count.
    if old.review_due is null or old.review_due>today then raise invalid_parameter_value;end if;
    update cs_sheets.progress set manual=true,practice_status='solved',review_step=least(review_step+1,4),review_due=today+(array[1,3,7,14,30])[least(review_step+2,5)],last_practiced=today where uid=p_uid and problem_id=pid;
    insert into cs_sheets.practice_days values(p_uid,pid,today) on conflict do nothing;
   else
    if (p_args ? 'status' and (jsonb_typeof(p_args->'status') is distinct from 'string' or (p_args->>'status') not in ('pending','attempted','solved','review'))) or (p_args ? 'bookmarked' and jsonb_typeof(p_args->'bookmarked') is distinct from 'boolean') or (p_args ? 'notes' and (jsonb_typeof(p_args->'notes') is distinct from 'string' or length(p_args->>'notes')>10000)) or not(p_args ? 'status' or p_args ? 'notes' or p_args ? 'bookmarked') then raise invalid_parameter_value;end if;
    desired:=p_args->>'status';
    update cs_sheets.progress set
      bookmarked=coalesce((p_args->>'bookmarked')::boolean,bookmarked),notes=coalesce(p_args->>'notes',notes),
      manual=case when desired='solved' then true when desired in ('pending','attempted') then false else manual end,
      practice_status=coalesce(desired,practice_status),
      review_due=case when desired='review' then today when desired='solved' then coalesce(review_due,today+1) when desired in ('pending','attempted') then null else review_due end,
      review_step=case when desired in ('pending','attempted','review') then 0 else review_step end,
      last_practiced=case when desired in ('attempted','solved','review') then today else last_practiced end
      where uid=p_uid and problem_id=pid;
    if desired='solved' and not old.manual then
      insert into cs_sheets.practice_days values(p_uid,pid,today) on conflict do nothing;
    end if;
   end if;
  end if;
  return jsonb_build_object('ok',true);
 end if;
 scope:=coalesce(p_args->>'scope','all');page_no:=coalesce((p_args->>'page')::int,1);
 search_text:=lower(trim(coalesce(p_args->>'q','')));topic_filter:=coalesce(p_args->>'topic','');difficulty_filter:=coalesce(p_args->>'difficulty','');platform_filter:=coalesce(p_args->>'platform','');state_filter:=coalesce(p_args->>'status','');roadmap_text:=lower(coalesce(p_args->>'roadmap',''));
 if roadmap_text ~ '(^|[^a-z])dp([^a-z]|$)' then roadmap_text:=regexp_replace(roadmap_text,'(^|[^a-z])dp([^a-z]|$)',' dynamic programming ','g');end if;
 if page_no not between 1 and 100 or length(search_text)>120 or length(topic_filter)>60 or length(roadmap_text)>120 or difficulty_filter not in ('','Easy','Medium','Hard','Unrated') or platform_filter not in ('','LeetCode','Codeforces','CSES') or state_filter not in ('','pending','attempted','solved','review') then raise invalid_parameter_value;end if;
 if scope not in ('all','bookmarks','due') then
  v_sheet_id:=scope::uuid;
  if not exists(select from cs_sheets.sheets where id=v_sheet_id and (owner=p_uid or owner is null and published)) then raise insufficient_privilege;end if;
 end if;
 if to_regclass('public.cs_lc_library') is not null and exists(select from cs_console.site_controls where singleton and leetcode) then
  execute 'select coalesce(array_agg(distinct slug),array[]::text[]) from public.cs_lc_library where user_id=$1 and deleted_at is null and first_solved_at is not null and slug in (select external_key from cs_sheets.bank where platform=''LeetCode'')' into imports using p_uid;
 end if;
 if exists(select from public.platform_accounts pa where pa.user_id=p_uid and pa.platform::text='CODEFORCES' and pa.verification_status::text='VERIFIED') and exists(select from cs_console.site_controls where singleton and codeforces) then
  select coalesce(array_agg(distinct x.external_problem_id),array[]::text[]) into verified_ids from public.problem_activity a join public.problems x on x.id=a.problem_id join cs_sheets.bank b on b.platform='Codeforces' and b.external_key=x.external_problem_id where a.user_id=p_uid and x.platform::text='CODEFORCES';
 end if;
 -- Read compact state once. Only the requested page includes private note contents.
 with facts as materialized (
 select b.*,coalesce(b.learning_stage,case b.difficulty when 'Easy' then 1 when 'Hard' then 3 else 2 end) stage,
 case b.topic when 'Implementation' then 1 when 'Math' then 2 when 'Arrays & Hashing' then 3 when 'Strings' then 4 when 'SQL Basics' then 3 when 'SQL Joins' then 5 when 'SQL Aggregation' then 6 when 'SQL Subqueries' then 7 when 'Sorting & Intervals' then 5 when 'Two Pointers' then 6 when 'Binary Search' then 7 when 'Sliding Window' then 8 when 'Stacks' then 9 when 'Linked Lists' then 10 when 'Matrix' then 11 when 'Backtracking' then 12 when 'Trees' then 13 when 'Heaps' then 14 when 'Graphs' then 15 when 'Tries' then 16 when 'Dynamic Programming' then 17 when 'Range Queries' then 18 else 19 end topic_order,
 coalesce(p.manual,false) manual,coalesce(p.bookmarked,false) bookmarked,coalesce(p.practice_status,'pending') raw_status,p.review_due,p.last_practiced,
 b.platform='LeetCode' and b.external_key=any(imports) imported,b.platform='Codeforces' and b.external_key=any(verified_ids) verified
 from cs_sheets.bank b left join cs_sheets.progress p on p.problem_id=b.id and p.uid=p_uid
 ), known as materialized (
 select f.*, (manual or imported or verified) completed,
 case when raw_status='review' or review_due<=today then 'review' when manual or imported or verified then 'solved' when raw_status='attempted' then 'attempted' else 'pending' end status
 from facts f
 ), scoped as materialized (
 select k.*,m.position from known k left join cs_sheets.members m on m.sheet_id=v_sheet_id and m.problem_id=k.id
 where (scope='all' or scope='bookmarks' and k.bookmarked or scope='due' and k.review_due<=today or m.problem_id is not null)
 ), prerequisite_map(topic,requires) as (
 values ('Two Pointers','Arrays & Hashing'),('Sliding Window','Two Pointers'),('Binary Search','Sorting & Intervals'),('Stacks','Arrays & Hashing'),('Linked Lists','Arrays & Hashing'),('Trees','Stacks'),('Graphs','Trees'),('Heaps','Arrays & Hashing'),('Backtracking','Arrays & Hashing'),('Dynamic Programming','Arrays & Hashing'),('Tries','Strings'),('Range Queries','Arrays & Hashing'),('SQL Joins','SQL Basics'),('SQL Aggregation','SQL Basics'),('SQL Subqueries','SQL Aggregation')
 ), readiness as (
 select k.id,m.requires,not exists(select from scoped a where a.topic=m.requires and a.stage=1 group by a.topic having count(*) filter(where a.completed)<least(2,count(*))) ready
 from scoped k left join prerequisite_map m on m.topic=k.topic
 ), filtered as materialized (
 select * from scoped k where (search_text='' or strpos(lower(k.title||' '||k.topic||' '||k.platform),search_text)>0)
 and (topic_filter='' or k.topic=topic_filter) and (platform_filter='' or k.platform=platform_filter) and (difficulty_filter='' or k.difficulty=difficulty_filter) and (state_filter='' or k.status=state_filter)
 and (roadmap_text='' or exists(select from regexp_split_to_table(roadmap_text,'[^a-z0-9]+') t(word) where length(t.word)>2 and t.word not in ('the','and','with','for','introduction','basics','advanced','practice','learning','problem','solving','fundamentals') and strpos(lower(k.topic||' '||k.title),regexp_replace(t.word,'s$',''))>0))
 ), page_rows as (
 select f.* from filtered f order by f.stage,f.topic_order,f.position nulls last,f.title,f.id limit page_size offset ((page_no-1)*page_size)
 ), sheet_counts as (
 select s.id,s.title,s.description,s.owner is not null custom,s.revision,count(m.problem_id)::int total,count(k.id) filter(where k.completed)::int completed,
 case when s.id=v_sheet_id and s.owner=p_uid then coalesce(jsonb_agg(m.problem_id order by m.position) filter(where m.problem_id is not null),'[]'::jsonb) else null end ids
 from cs_sheets.sheets s left join cs_sheets.members m on m.sheet_id=s.id left join known k on k.id=m.problem_id
 where (s.owner is null and s.published) or s.owner=p_uid group by s.id
 ), patterns as (
 select k.topic,count(*)::int total,count(*) filter(where k.completed)::int completed,count(*) filter(where k.status='attempted')::int attempted,count(*) filter(where k.status='review')::int review from scoped k group by k.topic
 )
 select jsonb_build_object(
 'today',today,'target',coalesce((select daily_target from cs_sheets.preferences where uid=p_uid),5),'dailyCompleted',(select count(*) from cs_sheets.practice_days where uid=p_uid and day=today),
 'total',(select count(*) from filtered),'page',page_no,'pageSize',page_size,
 'summary',(select jsonb_build_object('total',count(*),'completed',count(*) filter(where completed),'verified',count(*) filter(where verified),'imported',count(*) filter(where imported and not verified),'attempted',count(*) filter(where status='attempted'),'due',count(*) filter(where review_due<=today),'bookmarked',count(*) filter(where bookmarked)) from known),
 'scopeSummary',(select jsonb_build_object('total',count(*),'completed',count(*) filter(where completed)) from scoped),
 'sheets',(select coalesce(jsonb_agg(to_jsonb(s) order by s.custom,s.title),'[]') from sheet_counts s),
 'patterns',(select coalesce(jsonb_agg(to_jsonb(p) order by p.topic),'[]') from patterns p),
 'next',(select to_jsonb(n) from (select k.id,k.title,k.topic,k.difficulty,k.platform,k.url,k.status,k.stage,r.requires prerequisite,r.ready prerequisite_ready from scoped k join readiness r on r.id=k.id where k.review_due<=today or not k.completed order by case when k.review_due<=today then 0 else 1 end,case when r.ready then 0 else 1 end,k.stage,k.topic_order,case when k.status='attempted' then 0 else 1 end,k.position nulls last,k.title,k.id limit 1)n),
 'problems',(select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('notes',coalesce(p.notes,'')) order by r.stage,r.topic_order,r.position nulls last,r.title,r.id),'[]') from page_rows r left join cs_sheets.progress p on p.problem_id=r.id and p.uid=p_uid)
 ) into result;
 return result;
end $fn$;
revoke all on function public.cs_sheets_v2(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_sheets_v2(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;

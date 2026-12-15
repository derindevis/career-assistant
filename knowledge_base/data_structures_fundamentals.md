# Data structures fundamentals

## Linear structures

Arrays store elements in contiguous memory and give constant-time access by index but costly middle insertion. Linked lists chain nodes with pointers, making insertion cheap once the position is known. A stack is last-in first-out for undo and parsing; a queue is first-in first-out for scheduling.

## Hashing and trees

A hash table maps keys to values with average constant-time lookup and is used for sets, caches, and counting. A binary tree stores nodes with up to two children; a binary search tree keeps smaller values on the left and larger on the right for logarithmic search when balanced. A heap keeps the smallest or largest element at the root for priority queues.

## Graphs and complexity

Graphs model connections such as routes and social networks, traversed with breadth-first or depth-first search. State time complexity with Big-O notation, such as O(1) for array indexing, O(n) for linear scan, and O(log n) for binary search on a sorted array.

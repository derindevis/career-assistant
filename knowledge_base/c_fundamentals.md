# C interview fundamentals

## Compilation and types

C source is compiled into machine code: preprocessing expands headers, the compiler checks types, and the linker combines object files into an executable. Basic types include `int`, `char`, `float`, and `double`, with `sizeof` showing storage size.

## Pointers and memory

A pointer stores the address of a variable. Dynamic memory is allocated with `malloc` and released with `free`; every successful allocation needs a matching free to avoid memory leaks. Dereferencing a null or uninitialized pointer is undefined behaviour.

## Arrays, strings, and structs

Arrays store contiguous elements and decay to pointers when passed to functions. C strings are arrays of characters ending in a null terminator, so buffer bounds must be checked. A `struct` groups related fields into one type.

## Interview explanation

Describe the memory layout, who owns allocated memory, and what happens on invalid input or failed allocation.

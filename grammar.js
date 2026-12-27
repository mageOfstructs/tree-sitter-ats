/**
 * @file Applied Type System
 * @author mage <mageOfStructs@proton.me>
 * @license GPLv3
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

function list1(inner, delim = ",") {
  return seq(inner, repeat(seq(delim, inner)));
}

function list(inner, delim) {
  return optional(list1(inner, delim));
}

export default grammar({
  name: "ats",

  conflicts: ($) => [
    [$.fcall, $._expression, $.ftempl_application],
    [$.fcall, $._expression],
    [$.fcall, $.ftempl_application],
  ],

  rules: {
    source_file: ($) => repeat($._statement),

    _statement: ($) =>
      choice(
        $.binding,
        $.function_binding,
        $.typedef_binding,
        $.cpp_directive,
        $.impl,
        $.local_block,
        $.datatype_declaration,
      ),

    _generic_binding: ($) =>
      choice($.binding, $.function_binding, $.typedef_binding),
    binding: ($) =>
      prec(
        1,
        seq(
          choice("val", "val-", "val+"),
          choice(seq($.identifier, optional($._type_spec)), $._pattern),
          "=",
          $._expression,
          repeat(seq("and", $.identifier, "=", $._expression)),
        ),
      ),

    function_generics_spec: ($) =>
      seq(list1($.identifier), ":", choice($.generic_type, $.basic_type), "}"),
    function_binding: ($) =>
      seq(
        choice("fn", "fun", "fnx"),
        repeat(seq("{", $.function_generics_spec)),
        $.identifier,
        repeat(seq("{", $.function_generics_spec)),
        repeat1($.param_list),
        optional($._function_ret_type),
        "=",
        $._expression,
        repeat(
          seq(
            "and",
            $.identifier,
            $.param_list,
            optional($._function_ret_type),
            "=",
            $._expression,
          ),
        ),
      ),
    _function_ret_type: ($) =>
      seq(choice(":", seq(":<", $._closure_end)), $._type),
    typedef_binding: ($) =>
      seq(
        "typedef",
        $.identifier,
        optional($._typedecl_generic_params),
        "=",
        $._type,
      ),
    _typedecl_generic_params: ($) =>
      seq("(", list(seq($.identifier, ":", $.generic_type)), ")"),
    datatype_declaration: ($) =>
      seq(
        "datatype",
        $.identifier,
        optional($._typedecl_generic_params),
        "=",
        optional("|"),
        list($.constructor, "|"),
      ),
    constructor: ($) =>
      seq(
        $.identifier,
        optional(seq("(", list1($.identifier), ")")),
        "of",
        $._type,
      ),

    local_block: ($) =>
      seq(
        "local",
        repeat($._generic_binding),
        "in",
        repeat($._statement),
        "end",
      ),
    impl: ($) =>
      seq("implement", $.identifier, $.param_list, "=", $._expression),

    identifier: ($) => /[a-zA-Z_][a-zA-Z0-9_]*/,
    fcall: ($) =>
      seq(
        choice(
          seq(choice($.identifier, $.special_fname), optional($.type_params)),
          $.fcall,
          $.lambda,
        ),
        $._passed_params,
      ),

    _inner_type_params: ($) => seq(list1($._type)),
    type_params: ($) =>
      seq(
        "<",
        $._inner_type_params,
        repeat(seq("><", $._inner_type_params)),
        ">",
      ),
    _passed_params: ($) =>
      prec(
        2,
        choice(
          seq("(", list($._expression), ")"),
          choice($.identifier, $._primary_expression),
        ),
      ),

    _pattern: ($) =>
      choice(
        $.tuple_dpattern,
        $.record_dpattern,
        $.cons_dpattern,
        $.identifier,
      ),
    tuple_dpattern: ($) => seq("(", list($._pattern), ")"),
    record_dpattern: ($) =>
      seq(
        "@{",
        list(field("record_assignment", seq($.identifier, "=", $._pattern))),
        optional(seq(",", "...")),
        "}",
      ),
    cons_dpattern: ($) =>
      seq($.identifier, choice(seq("(", list($._pattern), ")"), "_")),

    _expression: ($) =>
      choice(
        $.identifier,
        $._primary_expression,
        $.unary_expression,
        $.binary_expression,
        $.let_expr,
        $.where_expr,
        $.if_expr,
        $.seq_expr,
        $.case_expr,
        $.fcall,
        $.ftempl_application,
      ),

    ftempl_application: ($) => seq($.identifier, $.type_params),
    seq_expr: ($) =>
      choice(
        seq("(", list($._expression, ";"), optional(";"), ")"),
        seq(
          "begin",
          list($._expression, ";"),
          prec(1, seq(optional(";"), "end")), // give the end more precedence so the parser won't accidentally confuse it for another identifier
        ),
      ),
    let_expr: ($) =>
      seq("let", repeat($._generic_binding), "in", $._expression, "end"),
    where_expr: ($) =>
      prec(
        1,
        seq($._expression, "where", "{", repeat($._generic_binding), "}"),
      ),
    if_expr: ($) =>
      prec.right(
        seq(
          "if",
          $._expression,
          "then",
          $._expression,
          optional(seq("else", $._expression)),
        ),
      ),
    case_expr: ($) =>
      prec.left(
        seq(
          choice("case", "case-", "case+"),
          $._expression,
          "of",
          optional("|"),
          list(
            seq(
              $._pattern,
              optional(seq("when", $._conditional_expression)),
              "=>",
              choice($._expression, seq("{", repeat1($._statement), "}")),
            ),
            "|",
          ),
        ),
      ),

    _conditional_expression: ($) =>
      choice($.unary_expression, $.binary_expression, $.identifier),
    unary_expression: ($) =>
      prec(
        5,
        choice(
          seq("not", "(", $._expression, ")"),
          seq("~", $._expression),
          seq("(", $._expression, ")"),
          seq($.identifier, repeat1(seq(".", choice($.identifier, $.index)))),
        ),
      ),

    binary_expression: ($) =>
      prec.left(
        choice(
          prec(4, seq($._expression, "*", $._expression)),
          prec(4, seq($._expression, "/", $._expression)),
          prec(3, seq($._expression, "+", $._expression)),
          prec(3, seq($._expression, "-", $._expression)),
          prec(2, seq($._expression, "=", $._expression)),
          prec(2, seq($._expression, "<>", $._expression)),
          prec(2, seq($._expression, ">=", $._expression)),
          prec(2, seq($._expression, "<=", $._expression)),
          prec(2, seq($._expression, ">", $._expression)),
          prec(2, seq($._expression, "<", $._expression)),
          prec(1, seq($._expression, "andalso", $._expression)),
          prec(1, seq($._expression, "orelse", $._expression)),
          prec(
            1,
            seq(
              $._expression,
              field("infix_op", seq("\\", $.identifier)),
              $._expression,
            ),
          ),
        ),
      ),

    param_list: ($) => seq("(", list($.typed_name), ")"),

    _primary_expression: ($) =>
      prec.left(
        seq(
          choice(
            $.number,
            $.char,
            $.string,
            $.unit,
            $.lambda,
            $.boolean,
            $.record_literal,
            $.tuple_literal,
          ),
          field("type", optional($._type_spec)),
        ),
      ),
    index: ($) => /[0-9]+/,
    number: ($) => /[0-9]+\.?[0-9]*[eE]?[+-]?[0-9]*/,
    char: ($) => seq("'", /[^'\\]|(\\.)/, "'"),
    string: ($) => /"(\\[\s\S]|[^"\\])*"/,
    boolean: ($) => choice("true", "false"),
    unit: ($) => "()",
    lambda: ($) =>
      seq(
        "lam",
        choice(
          seq("(", list(seq($.identifier, optional($._type_spec))), ")"),
          $.identifier,
        ),
        optional(seq($._type_spec, optional(seq("<", $._closure_end)))),
        choice("=>", seq("=<", $._closure_end)),
        $._expression,
      ),

    tuple_literal: ($) =>
      prec(1, seq(choice("@(", "'(", "("), list($._expression), ")")),
    record_literal: ($) =>
      seq(choice("@{", "'{"), list(seq($.identifier, "=", $._expression)), "}"),
    special_fname: ($) => choice("$extfcall"),

    typed_name: ($) => seq($.identifier, $._type_spec),
    _type_spec: ($) => seq(":", $._type),
    _type_list: ($) => seq("(", list($._type), ")"),
    _type: ($) =>
      prec.left(
        choice(
          $.basic_type,
          $.tuple_type,
          $.function_type,
          $.record_type,
          seq($.identifier, optional($._type)),
          $.generic,
        ),
      ),
    generic: ($) => prec(1, seq($.identifier, "(", list($._type), ")")),
    tuple_type: ($) => $._type_list,
    record_type: ($) => seq("@{", list(seq($.identifier, "=", $._type)), "}"),
    function_type: ($) =>
      prec.right(
        1,
        seq(
          choice($._type_list, $._type),
          choice("->", $.closure_spec),
          $._type,
        ),
      ),
    basic_type: ($) =>
      choice(
        "int",
        "double",
        "void",
        "bool",
        "char",
        "schar",
        "uchar",
        "float",
        "uint",
        "lint",
        "ulint",
        "llint",
        "ullint",
        "size_t",
        "ssize_t",
        "sint",
        "usint",
        "string",
      ),
    generic_type: ($) => choice("t@ype", "type", "t0p"),
    closure_spec: ($) => seq("-<", $._closure_end),
    _closure_end: ($) => choice("cloref1>", "cloref>"),

    block_comment: ($) =>
      choice(
        seq("/*", new RustRegex("[^*]*\\*+([^/*][^*]*\\*+)*"), "/"),
        seq("(*", new RustRegex("[^*]*\\*+([^)*][^*]*\\*+)*"), ")"),
      ),

    single_comment: ($) => seq("//", /.*/),
    eof_comment: ($) => seq("////", new RustRegex("(?s).*")),
    cpp_directive: ($) => /#.*/,
  },

  extras: ($) => [
    " ",
    "\t",
    "\n",
    $.single_comment,
    $.block_comment,
    $.eof_comment,
  ],
});

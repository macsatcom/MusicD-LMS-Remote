package Plugins::MallardHelper::JS;

# JAVASCRIPT'S RULES, WHERE PERL'S DIFFER (bug-list item 70): the plugin's ports answer as the server's JavaScript does,
# so the few places the two languages disagree are written once here — what counts as white space (\s), String(v),
# truthiness (the text "0" is TRUE there), Number(v), and a JSON number told from a JSON string.

use strict;
use Encode ();
use B ();

our $WSC = '\t\n\x{0B}\f\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}';   # JavaScript's \s, for inside a [class]
our $WS = qr/[$WSC]/;   # JavaScript's \s
our $W = 'A-Za-z0-9_';   # JavaScript's \w (ASCII), for inside a [class]: \b is (?<![$W]) before a word, (?![$W]) after

# A JSON number, not a string: Perl held it as a number, and it isn't ONLY text. (A number later printed as text keeps its
# number flags, and on Perls before 5.36 gains the public text flag too: it is still a number. The plugin's ONE copy.)
sub isNum { my $v = shift; return 0 unless defined $v && !ref $v; my $f = B::svref_2object(\$v)->FLAGS; ($f & (B::SVf_IOK() | B::SVf_NOK())) ? 1 : 0 }
sub isBool { my $v = shift; ref $v && (ref $v eq 'JSON::PP::Boolean' || ref $v eq 'JSON::XS::Boolean' || ref $v eq 'Types::Serialiser::Boolean') ? 1 : 0 }
sub trim { my $s = shift; $s =~ s/^$WS+//; $s =~ s/$WS+$//; $s }
# encodeURIComponent: the UTF-8 bytes, all but A–Z a–z 0–9 - _ . ! ~ * ' ( ) as %XX.
sub encodeURIComponent { my $b = Encode::encode('UTF-8', str(shift)); $b =~ s/([^A-Za-z0-9\-_.!~*'()])/sprintf('%%%02X', ord $1)/ge; $b }

# String(v): null is "null", an array its elements joined by commas, an object "[object Object]".
sub str {
	my $v = shift;
	return 'null' unless defined $v;
	return ($$v ? 'true' : 'false') if isBool($v);
	return join(',', map { defined $_ ? str($_) : '' } @$v) if ref $v eq 'ARRAY';
	return '[object Object]' if ref $v;
	return "$v";
}

# Whether v is true in JavaScript: any object or array, a non-zero number, non-empty text ("0" too).
sub truthy {
	my $v = shift;
	return 0 unless defined $v;
	return ($$v ? 1 : 0) if isBool($v);
	return 1 if ref $v;
	return $v != 0 ? 1 : 0 if isNum($v);
	return length $v ? 1 : 0;
}

# Number(v), or undef for NaN. A Perl undef is JSON null (0): a key that is ABSENT is undefined (NaN) — test `exists` first.
sub num {
	my $v = shift;
	return 0 unless defined $v;
	return ($$v ? 1 : 0) if isBool($v);
	return undef if ref $v eq 'HASH';
	return @$v == 0 ? 0 : @$v == 1 ? num(ref $v->[0] ? $v->[0] : str($v->[0])) : undef if ref $v eq 'ARRAY';
	return 0 + $v if isNum($v);
	my $s = trim("$v");
	return 0 if $s eq '';
	return hex($1) if $s =~ /^0[xX]([0-9a-fA-F]+)$/;
	return 0 + $s if $s =~ /^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
	return $1 eq '-' ? -9**9**9 : 9**9**9 if $s =~ /^([+-]?)Infinity$/;
	return undef;
}

1;

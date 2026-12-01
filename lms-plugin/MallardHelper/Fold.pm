package Plugins::MallardHelper::Fold;

# UNICODE FOLDING AND ORDER, IN ONE PLACE (bug-list item 70): Unicode::Normalize and Unicode::Collate are part of every
# full Perl, but a minimal install (an RPM without its weak dependencies) can leave them out — and a module the plugin
# can't load kills the whole plugin. So both are loaded here, guarded: without them the plugin still runs, sorts by
# plain lower case and folds no accents, and says so in Lyrion's log (favourite keys would then differ from the
# server's for accented titles: worth the loud line).

use strict;

my ($log, $warned, $nfkd, $order, $base);

sub init { $log = shift; _load() }

sub _load {
	return if defined $nfkd;
	$nfkd = eval { require Unicode::Normalize; \&Unicode::Normalize::NFKD } || 0;
	my $c = eval { require Unicode::Collate; 1 };
	$order = $c ? Unicode::Collate->new(variable => 'non-ignorable') : 0;   # localeCompare's order
	$base = $c ? Unicode::Collate->new(level => 1) : 0;                     # localeCompare's { sensitivity: "base" }
	if ((!$nfkd || !$order) && $log && !$warned++) {
		$log->error('Mallard: this Perl lacks ' . join(' and ', (!$nfkd ? 'Unicode::Normalize' : ()), (!$order ? 'Unicode::Collate' : ()))
			. ': accents are not folded and names sort by plain lower case. Install the full Perl core to fix it.');
	}
}

# NFKD (compatibility decomposition), or the text as it is.
sub nfkd { _load(); my $s = shift; $nfkd ? $nfkd->($s) : $s }

# JavaScript's localeCompare(a, b), and with { sensitivity: "base" }.
sub cmpLocale { _load(); my ($a, $b) = @_; $order ? $order->cmp($a, $b) : (lc $a cmp lc $b || $a cmp $b) }
# cmpLocale's order as one key per string (`cmp` on two keys is cmpLocale on the strings: Unicode::Collate's cmp is
# its sort keys compared; without it, lower case then the string, "\0" between, sorts as lc cmp || cmp) — worked out once
# per string, not inside a sort's every comparison.
sub localeKey { _load(); my $s = shift // ''; $order ? $order->getSortKey($s) : lc($s) . "\0" . $s }
sub cmpBase { _load(); my ($a, $b) = @_; $base ? $base->cmp($a, $b) : lc $a cmp lc $b }

1;

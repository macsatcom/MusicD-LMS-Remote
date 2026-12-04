package Plugins::MallardHelper::Settings;

# THE APP'S SETTINGS, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/features.js's rules — the opt-in features
# (a flag is on only when stored true), and the Home rows' layout repaired (unknown ids dropped, each once, every known row
# there: one the stored layout has never heard of is appended switched ON). The settings are the store's "settings"
# (lms-settings.json without the login, address or keys). lib/plugin-parity.test.js holds it to the server's.

use strict;
use Plugins::MallardHelper::JS;

our @FEATURE_IDS = qw(labels smartPicks shelf diagnostics);
our @HOME_ROW_IDS = qw(bookmarks unplayed history favourites phone downloads picks random library lotw genres later wishlist lbforyou lbnew);

sub _isFalse { my $v = shift; ref $v && "$v" =~ /^(?:0|false)$/ ? 1 : 0 }   # a JSON false (JavaScript's === false)
sub _isTrue { my $v = shift; ref $v && !_isFalse($v) && "$v" =~ /^(?:1|true)$/ ? 1 : 0 }
sub isBool { my $v = shift; ref $v && (_isTrue($v) || _isFalse($v)) ? 1 : 0 }

# The Home rows as stored, repaired: [{ id, on }] for every known row.
sub repairHomeRows {
	my $stored = shift;
	my %valid = map { $_ => 1 } @HOME_ROW_IDS;
	my (@out, %seen);
	if (ref $stored eq 'ARRAY') {
		for my $r (@$stored) {
			my $id = ref $r eq 'HASH' && defined $r->{id} && !ref $r->{id} && !Plugins::MallardHelper::JS::isNum($r->{id}) ? $r->{id} : undef;   # a string id
			next if !defined $id || !$valid{$id} || $seen{$id}++;
			push @out, { id => $id, on => (_isFalse($r->{on}) ? \0 : \1) };
		}
	}
	# A missing row in its own place (lib/features.js): after the nearest row before it that the layout has, else the top.
	for my $i (0 .. $#HOME_ROW_IDS) {
		my $id = $HOME_ROW_IDS[$i];
		next if $seen{$id}++;
		my $at = 0;
		J: for (my $j = $i - 1; $j >= 0; $j--) { for my $k (0 .. $#out) { if ($out[$k]{id} eq $HOME_ROW_IDS[$j]) { $at = $k + 1; last J } } }
		splice @out, $at, 0, { id => $id, on => \1 };
	}
	return \@out;
}

# Every feature's flag: on only when stored true.
sub features { my $s = shift || {}; return { map { ($_ => (_isTrue($s->{$_}) ? \1 : \0)) } @FEATURE_IDS } }

# Whether feature [id] is on, as Perl reads it (1/0: features()'s \0 is a reference, and a reference is always TRUE).
sub enabled { my ($s, $id) = @_; _isTrue((ref $s eq 'HASH' ? $s : {})->{$id}) ? 1 : 0 }

# For the parity test: the ids are the server's.
sub _ids { { features => [@FEATURE_IDS], rows => [@HOME_ROW_IDS] } }

1;

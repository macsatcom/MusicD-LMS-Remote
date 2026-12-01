package Plugins::MallardHelper::LabelSources;

# WHAT EACH LABEL SOURCE'S ANSWER SAYS (bug-list item 70, Step 5): lib/labelsources.js — the label line of Lyrion's own
# album info (the Qobuz plugin's "Music Label: …") and its Qobuz section, MusicBrainz's release search and release-by-id
# answers, iTunes's album search. lib/plugin-parity-apps.test.js holds them to the server's. Change one, change both.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Labels;
use Plugins::MallardHelper::Search;

my $WS = $Plugins::MallardHelper::JS::WS;
my $LABEL_LINE = qr/^$WS*(?:Music Label|Musiklabel|Muzieklabel|Label)$WS*:$WS*([^\n\r\x{2028}\x{2029}]+?)$WS*\z/i;   # JavaScript's . stops at a line break

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub words { my $it = shift; ref $it eq 'HASH' ? Plugins::MallardHelper::JS::str(_t($it->{name}) ? $it->{name} : _t($it->{text}) ? $it->{text} : _t($it->{title}) ? $it->{title} : '') : '' }
sub rowsOf { my $r = shift; ref $r eq 'HASH' ? (ref $r->{loop_loop} eq 'ARRAY' ? $r->{loop_loop} : ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : []) : [] }
sub labelIn { for (@{ shift() || [] }) { return $1 if words($_) =~ $LABEL_LINE && length $1 } undef }

# The album info row that opens the Qobuz plugin's section: its item id, or undef (none).
sub qobuzSection {
	my ($s) = grep { ref $_ eq 'HASH' && words($_) =~ /qobuz/i && (exists $_->{id} || _t($_->{params})) } @{ shift() || [] };
	return undef unless $s;
	return exists $s->{id} ? $s->{id} : ref $s->{params} eq 'HASH' ? $s->{params}{item_id} : undef;
}

# Lucene escaping for the release search (& and | too).
sub mbQuote { (my $s = Plugins::MallardHelper::JS::str(shift)) =~ s/([+\-&|!(){}\[\]^"~*?:\\\/])/\\$1/g; $s }

# MusicBrainz's release search: the first release naming a label, { label, mbid, year }, or undef.
sub mbSearchLabel {
	my $json = shift;
	for my $r (@{ ref $json eq 'HASH' && ref $json->{releases} eq 'ARRAY' ? $json->{releases} : [] }) {
		my $li = ref $r eq 'HASH' && ref $r->{'label-info'} eq 'ARRAY' ? $r->{'label-info'}[0] : undef;
		my $l = ref $li eq 'HASH' && ref $li->{label} eq 'HASH' ? $li->{label} : undef;
		next unless $l && _t($l->{name});
		my $date = _t($r->{date}) ? Plugins::MallardHelper::JS::str($r->{date}) : '';
		return { label => $l->{name}, mbid => (_t($l->{id}) ? $l->{id} : undef), year => ($date =~ /^([0-9]{4})/ ? $1 : undef) };
	}
	return undef;
}

# MusicBrainz's answer for one release (inc=labels): its first label's name, or undef.
sub mbReleaseLabel {
	my $json = shift;
	my ($li) = grep { ref $_ eq 'HASH' && ref $_->{label} eq 'HASH' && _t($_->{label}{name}) } @{ ref $json eq 'HASH' && ref $json->{'label-info'} eq 'ARRAY' ? $json->{'label-info'} : [] };
	return $li ? $li->{label}{name} : undef;
}

# iTunes's album search: the recordLabel of the same title, else the same artist, else the first; undef for none or not a label.
sub itunesLabel {
	my ($json, $title, $artist) = @_;
	my $results = ref $json eq 'HASH' && ref $json->{results} eq 'ARRAY' ? $json->{results} : undef;
	return undef unless $results && @$results;
	my $n = sub { Plugins::MallardHelper::Search::normalize(shift // '') // '' };
	my $nt = $n->($title);
	my ($match) = grep { ref $_ eq 'HASH' && $n->(_t($_->{collectionName}) ? $_->{collectionName} : '') eq $nt } @$results;
	if (!$match && _t($artist)) { my $na = $n->($artist); ($match) = grep { ref $_ eq 'HASH' && $n->(_t($_->{artistName}) ? $_->{artistName} : '') eq $na } @$results }
	$match ||= $results->[0];
	my $label = ref $match eq 'HASH' ? $match->{recordLabel} : undef;
	return !_t($label) || Plugins::MallardHelper::Labels::isLikelyNotALabel($label) ? undef : $label;
}

1;

package Plugins::MallardHelper::ApiStreamingAlbum;

# EVERY VERSION'S PAGE SAYS THE SAME (owner, 3 Dec, bug-list item 137: "All must display release date, format, album time,
# genre"): a Qobuz or TIDAL album's facts, as the library album page shows a library album's —
#   GET /mallard/api/streaming/album?url=|token=|service=&title=&artist=&year=
#     → { service, id, released, quality, hires, length, genre, offset, tracks: [{ title, duration, tracknum, disc }] }
# From the service's own album (ById.pm `mallard album`, the id found as ApiStreamingLib finds it); what the service doesn't
# say (TIDAL names no genre) from the library's copy of the same record (`libraryCopy`: its title without the edition, its
# artist), whose `offset` is sent too. Kept half an hour by service and id. Both apps draw it (Mallard AppAlbumPage, the
# web's app-album.js); /mallard/api/album/versions takes the same names for the page's Versions (ApiDiscography.pm).

use strict;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::ApiStreamingLib;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Discography;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::StreamingLib;

use constant KEEP => 1800;
my %kept;   # "service:id" → { at, album }

sub routes { ('streaming/album' => \&_answer) }

sub _key { my ($title, $artist) = @_; Plugins::MallardHelper::Discography::keyOf($title) . '|' . (Plugins::MallardHelper::Search::artistKey(Plugins::MallardHelper::StreamingLib::rowArtist($artist)) // '') }

# The library's copy of the record [title] by [artist] names (its title without the edition words, its artist), the main
# one first; undef when the library hasn't it. Looked up through a table made once per index.
sub libraryCopy {
	my ($ix, $title, $artist) = @_;
	return undef unless $ix && $ix->{records};
	my $table = Plugins::MallardHelper::Search::tableOf('recordKey', $ix->{records}, sub {
		my %m;
		for my $r (@{ $_[0] }) { push @{ $m{ _key($r->{title}, $r->{subtitle}) } }, $r }
		\%m;
	});
	my @hits = @{ $table->{ _key($title, $artist) } || [] };
	my ($main) = grep { !defined $_->{versionOf} } @hits;
	return $main || $hits[0];
}

# A service's rate in Hz: Qobuz says kHz (44.1, 96).
sub _hz { my $n = Plugins::MallardHelper::JS::num(shift); return undef unless defined $n && $n > 0; $n < 1000 ? $n * 1000 : $n }

# What the page shows of [al] (the service's answer, or undef) and [lib] (the library's copy, or undef).
sub facts {
	my ($a, $al, $lib) = @_;
	my %out = (service => $a->{service}, id => (defined $a->{id} ? Plugins::MallardHelper::JS::str($a->{id}) : undef));
	my @tracks;
	my $length = 0;
	if ($al) {
		my $loop = ref $al->{tracks_loop} eq 'ARRAY' ? $al->{tracks_loop} : [];
		for my $t (@$loop) {
			my $d = Plugins::MallardHelper::JS::num($t->{duration});
			$length += $d if defined $d && $d > 0;
			push @tracks, { title => Plugins::MallardHelper::JS::str($t->{title} // ''), duration => (defined $d && $d > 0 ? 0 + $d : undef),
				tracknum => Plugins::MallardHelper::JS::num($t->{tracknum}), disc => Plugins::MallardHelper::JS::num($t->{disc}) };
		}
		my $whole = Plugins::MallardHelper::JS::num($al->{duration});
		$length = $whole if !$length && defined $whole && $whole > 0;
		my $bits = Plugins::MallardHelper::JS::num($al->{bits});
		my $f = { type => 'flc', bits => ($bits && $bits > 0 ? $bits : undef), rate => _hz($al->{rate}) };
		my $hires = (Plugins::MallardHelper::JS::num($al->{hires}) // 0) == 1;
		if ($f->{bits} || $f->{rate}) { $out{quality} = Plugins::MallardHelper::Albums::albumQualityLabel($f); $hires ||= Plugins::MallardHelper::Albums::albumIsHiRes($f) }
		elsif ($hires) { $out{quality} = 'Hi-Res' }   # TIDAL says only that
		elsif ((Plugins::MallardHelper::JS::num($al->{lossless}) // 0) == 1) { $out{quality} = '16/44.1' }
		$out{hires} = $hires ? \1 : \0;
		my $day = Plugins::MallardHelper::JS::str($al->{released} // '');
		$out{released} = $day if $day =~ /^[0-9]{4}(?:-[0-9]{2}(?:-[0-9]{2})?)?$/;
		my $g = Plugins::MallardHelper::JS::str($al->{genre} // '');
		$out{genre} = $g if length $g;
		my $y = Plugins::MallardHelper::JS::num($al->{year});
		$out{year} = 0 + $y if $y;
	}
	if ($lib) {
		$out{offset} = 0 + $lib->{offset};
		$out{genre} //= $lib->{genre} if length($lib->{genre} // '');
		$out{released} //= $lib->{released} if length($lib->{released} // '');
		$out{year} //= 0 + $lib->{year} if Plugins::MallardHelper::JS::num($lib->{year});
	}
	$out{length} = $length > 0 ? 0 + int($length + 0.5) : undef;
	$out{tracks} = \@tracks;
	return \%out;
}

sub _answer {
	my ($q, $done) = @_;
	my %q = map { my $v = $q->{$_}; ($_ => ref $v eq 'ARRAY' ? $v->[0] : $v) } keys %{ ref $q eq 'HASH' ? $q : {} };
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $a = Plugins::MallardHelper::StreamingLib::identify(\%q, sub { $ix && $ix->{byOffset}{ $_[0] } });
		return $done->(404, { error => "That isn't a Qobuz or TIDAL album" }) unless $a;
		my $lib = libraryCopy($ix, $a->{title}, $a->{artist});
		my $client = Plugins::MallardHelper::ApiStreamingLib::player() or return $done->(200, facts($a, undef, $lib));
		Plugins::MallardHelper::ApiStreamingLib::findId($a, $client, sub {
			return $done->(200, facts($a, undef, $lib)) unless defined $a->{id};
			my $k = "$a->{service}:$a->{id}";
			return $done->(200, facts($a, $kept{$k}{album}, $lib)) if $kept{$k} && time() - $kept{$k}{at} < KEEP;
			Plugins::MallardHelper::Ask::ask($client, ['mallard', 'album', "service:$a->{service}", "id:$a->{id}"], sub {
				my $r = shift;
				my $al = $r && defined $r->{count} ? $r : undef;
				$kept{$k} = { at => time(), album => $al } if $al;   # a failure isn't kept
				$done->(200, facts($a, $al, $lib));
			}, 25);
		}, 1);
	});
}

# A Qobuz album's facts by its names alone, to [cb]: the facts, or undef (owner, 3 Dec, item 141: Now playing's and the
# share card's release date for a streamed album the library hasn't). Found as the album page's are, kept as they are.
sub byNames {
	my ($title, $artist, $cb) = @_;
	return $cb->(undef) unless length($title // '') && length($artist // '');
	my $client = Plugins::MallardHelper::ApiStreamingLib::player() or return $cb->(undef);
	my $a = { service => 'qobuz', title => $title, artist => $artist };
	Plugins::MallardHelper::ApiStreamingLib::findId($a, $client, sub {
		return $cb->(undef) unless defined $a->{id};
		my $k = "qobuz:$a->{id}";
		return $cb->(facts($a, $kept{$k}{album}, undef)) if $kept{$k} && time() - $kept{$k}{at} < KEEP;
		Plugins::MallardHelper::Ask::ask($client, ['mallard', 'album', 'service:qobuz', "id:$a->{id}"], sub {
			my $r = shift;
			my $al = $r && defined $r->{count} ? $r : undef;
			$kept{$k} = { at => time(), album => $al } if $al;
			$cb->($al ? facts($a, $al, undef) : undef);
		}, 25);
	}, 1);
}

# For the parity-free unit test (lms-plugin/test/streamingalbum.t).
sub _facts { facts(@_) }

1;

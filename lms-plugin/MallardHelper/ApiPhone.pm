package Plugins::MallardHelper::ApiPhone;

# THIS PHONE'S CACHE AHEAD, SERVED BY LYRION (bug-list item 70, Step 78) — lib/phone-routes.js's ahead and file:
#   GET /mallard/api/phone/ahead?player_id=&count=[&q=opus]  { tracks: [{ id }] } — the next [count] tracks after the one
#        playing, in Lyrion's play order; and from then on the plugin KEEPS that many ready in that form (PhoneFiles.pm)
#   GET /mallard/api/phone/file?id=[&q=opus]   the track itself (a file Lyrion has, or a Qobuz/TIDAL stream fetched here),
#        bit-perfect, or its Opus (made here); Range by Lyrion's own sender. Not ready yet: held until it is (3 min at most).

use strict;
use Plugins::MallardHelper::PhoneFiles;

sub routes { ('phone/ahead' => \&_ahead, 'phone/file' => \&_file) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

sub _ahead {
	my ($q, $done) = @_;
	my $id = _q($q->{player_id}) // '';
	my $client = length $id ? Slim::Player::Client::getClient($id) : undef;
	return $done->(400, { error => 'player_id required' }) unless length $id;
	return $done->(404, { error => 'No such player' }) unless $client;
	my $count = _q($q->{count}) // 0;
	Plugins::MallardHelper::PhoneFiles::ahead($client, ("$count" =~ /^\s*(\d+)/ ? $1 : 0), ((_q($q->{q}) // '') eq 'opus'),
		sub { $done->(200, { tracks => shift }) });
}

sub _file {
	my ($q, $done) = @_;
	my $id = _q($q->{id}) // '';
	Plugins::MallardHelper::PhoneFiles::serve($id, ((_q($q->{q}) // '') eq 'opus'), sub {
		my ($code, $path, $type, $why) = @_;
		$path ? $done->($code, { __file => $path, type => $type }, { 'X-Content-Type-Options' => 'nosniff' }) : $done->($code, { error => $why });
	});
}

1;
